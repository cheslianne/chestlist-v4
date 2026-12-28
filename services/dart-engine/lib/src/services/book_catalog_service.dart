import 'dart:async';
import 'dart:convert';
import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

class _CacheEntry<T> {
  _CacheEntry(this.value, this.expiresAt);
  final T value;
  final DateTime expiresAt;
  bool get isExpired => DateTime.now().isAfter(expiresAt);
}

/// Parallel Open Library + Hardcover catalogue aggregator (ADR-065, ADR-066).
/// Features 24h in-memory cache, identical-query coalescing, and polite 1.1s
/// Open Library spacing.
class BookCatalogService {
  BookCatalogService({
    required http.Client client,
    this.hardcoverApiToken,
    this.cacheTtl = const Duration(hours: 24),
    this.openLibraryMinGap = const Duration(milliseconds: 1100),
  }) : _client = client;

  final http.Client _client;
  final String? hardcoverApiToken;
  final Duration cacheTtl;
  final Duration openLibraryMinGap;

  final Map<String, _CacheEntry<List<BookSearchResult>>> _searchCache =
      <String, _CacheEntry<List<BookSearchResult>>>{};
  final Map<String, Future<List<BookSearchResult>>> _inFlightSearches =
      <String, Future<List<BookSearchResult>>>{};
  final Map<String, _CacheEntry<BookDescriptionResult>> _descCache =
      <String, _CacheEntry<BookDescriptionResult>>{};

  DateTime? _lastOpenLibraryCall;

  Future<List<BookSearchResult>> search(String rawQuery, {int limit = 10}) async {
    final query = rawQuery.trim();
    if (query.length < 2 || query.length > 100) {
      throw const FormatException('Search query must be 2–100 characters.');
    }

    final cacheKey = '${query.toLowerCase()}::$limit';
    final cached = _searchCache[cacheKey];
    if (cached != null && !cached.isExpired) {
      return cached.value;
    }

    final existing = _inFlightSearches[cacheKey];
    if (existing != null) {
      return existing;
    }

    final future = _executeSearch(query, limit: limit).then((results) {
      _searchCache[cacheKey] =
          _CacheEntry<List<BookSearchResult>>(results, DateTime.now().add(cacheTtl));
      return results;
    }).whenComplete(() {
      _inFlightSearches.remove(cacheKey);
    });

    _inFlightSearches[cacheKey] = future;
    return future;
  }

  Future<List<BookSearchResult>> _executeSearch(
    String query, {
    required int limit,
  }) async {
    var openLibraryOk = false;
    var hardcoverOk = false;

    final olFuture = _searchOpenLibrary(query).then((value) {
      openLibraryOk = true;
      return value;
    }).catchError((Object _) => <BookSearchResult>[]);

    final hasHardcover =
        hardcoverApiToken != null && hardcoverApiToken!.trim().isNotEmpty;
    final hcFuture = hasHardcover
        ? _searchHardcover(query).then((value) {
            hardcoverOk = true;
            return value;
          }).catchError((Object _) => <BookSearchResult>[])
        : Future<List<BookSearchResult>>.value(const <BookSearchResult>[]);

    final results = await Future.wait<List<BookSearchResult>>(
      <Future<List<BookSearchResult>>>[olFuture, hcFuture],
    );

    if (!openLibraryOk && !hardcoverOk) {
      throw StateError('BOOK_SEARCH_UNAVAILABLE');
    }

    return mergeAndRankBooks(
      query: query,
      openLibrary: results[0],
      hardcover: results[1],
      limit: limit,
    );
  }

  Future<void> _respectOpenLibrarySpacing() async {
    if (openLibraryMinGap <= Duration.zero) return;
    final last = _lastOpenLibraryCall;
    if (last != null) {
      final elapsed = DateTime.now().difference(last);
      if (elapsed < openLibraryMinGap) {
        await Future<void>.delayed(openLibraryMinGap - elapsed);
      }
    }
    _lastOpenLibraryCall = DateTime.now();
  }

  Future<List<BookSearchResult>> _searchOpenLibrary(String query) async {
    await _respectOpenLibrarySpacing();
    final uri = Uri.https('openlibrary.org', '/search.json', <String, String>{
      'q': query,
      'limit': '15',
      'fields':
          'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,language',
    });

    final response = await _client.get(
      uri,
      headers: const <String, String>{
        'accept': 'application/json',
        'user-agent': 'Chestlist/4.0 (Library Book Search)',
      },
    ).timeout(const Duration(seconds: 8));

    if (response.statusCode != 200) {
      throw StateError('Open Library status ${response.statusCode}');
    }

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    final docs = (decoded['docs'] as List<dynamic>?) ?? const <dynamic>[];

    final parsed = <BookSearchResult>[];
    for (final raw in docs) {
      if (raw is! Map<String, dynamic>) continue;
      final title = (raw['title'] as String?)?.trim();
      final workKey = raw['key'] as String?;
      if (title == null || title.isEmpty || !isValidOpenLibraryWorkKey(workKey)) {
        continue;
      }
      final authors = ((raw['author_name'] as List<dynamic>?) ?? const <dynamic>[])
          .map((e) => e.toString().trim())
          .where((e) => e.isNotEmpty)
          .toList();
      final author = authors.isEmpty ? null : authors.first;
      final subjects = ((raw['subject'] as List<dynamic>?) ?? const <dynamic>[])
          .map((e) => e.toString())
          .toList();
      final languages = ((raw['language'] as List<dynamic>?) ?? const <dynamic>[])
          .map((e) => e.toString())
          .toList();

      parsed.add(
        BookSearchResult(
          key: workKey!,
          title: title,
          author: author,
          year: (raw['first_publish_year'] as num?)?.toInt(),
          totalPages: (raw['number_of_pages_median'] as num?)?.toInt(),
          coverId: (raw['cover_i'] as num?)?.toInt(),
          workKey: workKey,
          genres: mapSubjectsToCanonicalGenres(subjects),
          isFilipino: isFilipinoBook(
            author: author,
            languages: languages,
            subjects: subjects,
          ),
          source: 'open_library',
        ),
      );
    }
    return parsed;
  }

  Future<List<BookSearchResult>> _searchHardcover(String query) async {
    final token = hardcoverApiToken?.trim();
    if (token == null || token.isEmpty) return const <BookSearchResult>[];

    const gql = r'''
query SearchBooks($query: String!) {
  search(query: $query, query_type: "Book", per_page: 12, page: 1) {
    results
  }
}
''';

    final response = await _client
        .post(
          Uri.https('api.hardcover.app', '/v1/graphql'),
          headers: <String, String>{
            'content-type': 'application/json',
            'authorization': token.startsWith('Bearer ') ? token : 'Bearer $token',
          },
          body: jsonEncode(<String, Object?>{
            'query': gql,
            'variables': <String, Object?>{'query': query},
          }),
        )
        .timeout(const Duration(seconds: 8));

    if (response.statusCode != 200) {
      throw StateError('Hardcover status ${response.statusCode}');
    }

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    final data = decoded['data'] as Map<String, dynamic>?;
    final search = data?['search'] as Map<String, dynamic>?;
    final resultsObj = search?['results'] as Map<String, dynamic>?;
    final hits = (resultsObj?['hits'] as List<dynamic>?) ?? const <dynamic>[];

    final parsed = <BookSearchResult>[];
    for (final hit in hits) {
      if (hit is! Map<String, dynamic>) continue;
      final doc = hit['document'] as Map<String, dynamic>?;
      if (doc == null) continue;
      final title = (doc['title'] as String?)?.trim();
      final hcId = (doc['id'] as num?)?.toInt() ?? int.tryParse('${doc['id']}');
      if (title == null || title.isEmpty || hcId == null) continue;

      final authorNames = ((doc['author_names'] as List<dynamic>?) ?? const <dynamic>[])
          .map((e) => e.toString().trim())
          .where((e) => e.isNotEmpty)
          .toList();
      final author = authorNames.isEmpty ? null : authorNames.first;
      final imageObj = doc['image'] as Map<String, dynamic>?;
      final coverUrl = sanitizeHardcoverCoverUrl(imageObj?['url'] as String?);
      final rawGenres = ((doc['genres'] as List<dynamic>?) ?? const <dynamic>[])
          .map((e) => e.toString())
          .toList();

      parsed.add(
        BookSearchResult(
          key: 'hc:$hcId',
          title: title,
          author: author,
          year: (doc['release_year'] as num?)?.toInt(),
          totalPages: (doc['pages'] as num?)?.toInt(),
          hardcoverId: hcId,
          coverUrl: coverUrl,
          genres: mapSubjectsToCanonicalGenres(rawGenres),
          isFilipino: isFilipinoBook(author: author, subjects: rawGenres),
          source: 'hardcover',
        ),
      );
    }
    return parsed;
  }

  Future<BookDescriptionResult> fetchDescription({
    String? workKey,
    int? hardcoverId,
  }) async {
    final cacheKey = '${workKey ?? ''}::${hardcoverId ?? ''}';
    final cached = _descCache[cacheKey];
    if (cached != null && !cached.isExpired) {
      return cached.value;
    }

    BookDescriptionResult result =
        const BookDescriptionResult(description: null, source: null);

    if (isValidOpenLibraryWorkKey(workKey)) {
      await _respectOpenLibrarySpacing();
      final response = await _client.get(
        Uri.https('openlibrary.org', '$workKey.json'),
        headers: const <String, String>{
          'accept': 'application/json',
          'user-agent': 'Chestlist/4.0 (Library Book Description)',
        },
      ).timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body) as Map<String, dynamic>;
        final rawDesc = decoded['description'];
        final text = rawDesc is String
            ? rawDesc
            : rawDesc is Map<String, dynamic>
                ? rawDesc['value'] as String?
                : null;
        final cleaned = cleanBookDescription(text);
        if (cleaned != null) {
          result = BookDescriptionResult(
            description: cleaned,
            source: 'Open Library',
          );
        }
      }
    }

    _descCache[cacheKey] =
        _CacheEntry<BookDescriptionResult>(result, DateTime.now().add(cacheTtl));
    return result;
  }
}
