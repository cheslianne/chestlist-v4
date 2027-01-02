import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import '../http/json.dart';
import 'remembered.dart';

const ApiError bookSearchDown = ApiError(
  503,
  'BOOK_SEARCH_UNAVAILABLE',
  'Book search is not available right now. You can still type the book in.',
);

const Duration _day = Duration(days: 1);

/// Book search and descriptions (ADR-065, ADR-066): Open Library and, with a
/// token, Hardcover. Only the typed words or a book's number are sent, never
/// anything about the person. Either may be down; only both failing is an
/// error.
class BookCatalog {
  BookCatalog(ServerConfig config, http.Client client)
      : _openLibrary = _OpenLibrary(config.appUrl, client),
        _hardcover = config.hardcoverApiToken.isEmpty
            ? null
            : _Hardcover(config.hardcoverApiToken, config.appUrl, client);

  final _OpenLibrary _openLibrary;
  final _Hardcover? _hardcover;

  Future<List<Json>> search(String query) async {
    final words = collapseSpaces(query).toLowerCase();
    final (library, hardcover) = await (
      _orNull(_openLibrary.search(words)),
      _orNull(_hardcover?.search(words)),
    ).wait;
    if (library == null && hardcover == null) throw bookSearchDown;
    return mergeBookResults(
        query, library ?? const <Json>[], hardcover ?? const <Json>[]);
  }

  /// What the book is about and who says so; null when neither knows.
  Future<({String text, String source})?> describe({
    String? workKey,
    int? hardcoverId,
  }) async {
    var failed = false;
    Future<String?> ask(Future<String?> answer) async {
      try {
        return await answer;
      } on Exception {
        failed = true;
        return null;
      }
    }

    if (workKey != null && bookWorkKey.hasMatch(workKey)) {
      final text = await ask(_openLibrary.describe(workKey));
      if (text != null) return (text: text, source: 'Open Library');
    }
    if (hardcoverId != null && _hardcover != null) {
      final text = await ask(_hardcover.describe('$hardcoverId'));
      if (text != null) return (text: text, source: 'Hardcover');
    }
    if (failed) throw bookSearchDown;
    return null;
  }

  static Future<T?> _orNull<T>(Future<T>? answer) async {
    try {
      return await answer;
    } on Exception {
      return null;
    }
  }
}

Object? _body(http.Response response) =>
    decodeJson(utf8.decode(response.bodyBytes));

class _OpenLibrary {
  _OpenLibrary(this._appUrl, this._client);

  final String _appUrl;
  final http.Client _client;
  final Stopwatch _clock = Stopwatch()..start();
  Duration _nextTurn = Duration.zero;

  late final Remembered<List<Json>> search = Remembered<List<Json>>(
    (query) async => parseOpenLibrarySearch(
      await _get(
        Uri.https('openlibrary.org', '/search.json', <String, String>{
          'q': query,
          'fields':
              'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,language',
          'limit': '15',
        }),
      ),
    ).take(15).toList(),
    life: _day,
  );

  late final Remembered<String?> describe = Remembered<String?>(
    (workKey) async => parseWorkDescription(
        await _get(Uri.https('openlibrary.org', '$workKey.json'))),
    life: _day,
  );

  /// About one request a second, as Open Library asks. A long queue gives up.
  Future<Object?> _get(Uri url) async {
    final now = _clock.elapsed;
    final wait = _nextTurn > now ? _nextTurn - now : Duration.zero;
    if (wait > const Duration(seconds: 4)) throw bookSearchDown;
    _nextTurn = now + wait + const Duration(milliseconds: 1100);
    await Future<void>.delayed(wait);
    final response = await _client.get(url, headers: <String, String>{
      'accept': 'application/json',
      'user-agent': 'Chestlist ($_appUrl)',
    }).timeout(const Duration(seconds: 8));
    if (response.statusCode != 200) throw bookSearchDown;
    return _body(response);
  }
}

class _Hardcover {
  _Hardcover(String token, this._appUrl, this._client)
      // Hardcover's page copies the key with "Bearer " in front.
      : _token =
            token.replaceFirst(RegExp(r'^bearer\s+', caseSensitive: false), '');

  final String _token;
  final String _appUrl;
  final http.Client _client;

  late final Remembered<List<Json>> search = Remembered<List<Json>>(
    (query) async => _markTagalog(
      parseHardcoverSearch(
        await _ask(
          r'query Search($q: String!) { search(query: $q, query_type: "Book", per_page: 25, page: 1) { results } }',
          <String, Object?>{'q': query},
        ),
      ),
    ),
    life: _day,
  );

  late final Remembered<String?> describe = Remembered<String?>(
    (id) async => parseWorkDescription(
      _rows(
        await _ask(
          r'query About($id: Int!) { books(where: { id: { _eq: $id } }, limit: 1) { description } }',
          <String, Object?>{'id': int.parse(id)},
        ),
        'books',
      ).firstOrNull,
    ),
    life: _day,
  );

  static List<Json> _rows(Object? body, String key) {
    final data = body is Json ? body['data'] : null;
    return data is Json ? data.rows(key) : const <Json>[];
  }

  /// Marks books with a Tagalog edition. Only a hint for the order, so any
  /// problem is ignored.
  Future<List<Json>> _markTagalog(List<Json> books) async {
    final ids = <Object?>[
      for (final book in books)
        if (!book.flag('filipino')) book['hardcoverId'],
    ];
    if (ids.isEmpty) return books;
    try {
      final answer = await _ask(
        r'''query Tagalog($ids: [Int!]!, $codes: [String!]!) {
  editions(
    where: { book_id: { _in: $ids }, language: { _or: [{ code2: { _in: $codes } }, { code3: { _in: $codes } }] } }
    limit: 200
  ) { book_id }
}''',
        <String, Object?>{'ids': ids, 'codes': filipinoLanguageCodes},
        timeout: const Duration(seconds: 2),
      );
      final tagalog = <Object?>{
        for (final edition in _rows(answer, 'editions')) edition['book_id'],
      };
      return <Json>[
        for (final book in books)
          tagalog.contains(book['hardcoverId'])
              ? <String, Object?>{...book, 'filipino': true}
              : book,
      ];
    } on Exception {
      return books;
    }
  }

  Future<Object?> _ask(
    String query,
    Json variables, {
    Duration timeout = const Duration(seconds: 6),
  }) async {
    final request = http.Request(
        'POST', Uri.parse('https://api.hardcover.app/v1/graphql'))
      // The token must not follow a redirect to another site.
      ..followRedirects = false
      ..headers.addAll(<String, String>{
        'accept': 'application/json',
        'content-type': 'application/json',
        'authorization': 'Bearer $_token',
        'user-agent': 'Chestlist ($_appUrl)',
      })
      ..body =
          encodeJson(<String, Object?>{'query': query, 'variables': variables});
    final response = await http.Response.fromStream(
            await _client.send(request).timeout(timeout))
        .timeout(timeout);
    if (response.statusCode != 200) {
      // 401 or 403 means the key expired or lacks read:catalog.
      stderr.writeln('[books] Hardcover answered ${response.statusCode}');
      throw bookSearchDown;
    }
    final body = _body(response);
    if (body is Json && body['errors'] != null) {
      stderr.writeln('[books] Hardcover could not run the query');
      throw bookSearchDown;
    }
    return body;
  }
}
