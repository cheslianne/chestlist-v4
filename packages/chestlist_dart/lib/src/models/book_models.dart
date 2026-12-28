/// Pure Dart 3 Library models, genre matching, and Filipino-first ranking
/// aligned with ADR-065 and ADR-066.
library;

const List<String> canonicalBookGenres = <String>[
  'Fiction',
  'Romance',
  'Fantasy',
  'Sci-Fi',
  'Mystery',
  'Thriller',
  'Young Adult',
  'Historical',
  'Classic',
  'Filipiniana',
  'Non-Fiction',
  'Self-Help',
  'Psychology',
  'Biography',
  'Business',
  'Faith',
  'Poetry',
];

/// Curated Filipino authors whose English-titled editions may omit Tagalog metadata (ADR-066).
const Set<String> filipinoAuthorAllowlist = <String>{
  'jonaxx',
  'bob ong',
  'lualhati bautista',
  'ricky lee',
  'gwy saludes',
  '4reuminct',
  'beeyotch',
  'maxinejiji',
  'alyloony',
  'haveyouseenthisgirl',
  'f. sionil jose',
  'f. sionil josé',
  'nick joaquin',
  'jose rizal',
  'josé rizal',
  'ambeth ocampo',
  'jessica zafra',
  'marcelo santos iii',
  'lang leav',
  'ronaldo vivo jr.',
  'edgar calabia samar',
};

const Set<String> allowedHardcoverImageHosts = <String>{
  'assets.hardcover.app',
  'hardcover.app',
  'images.hardcover.app',
  'storage.googleapis.com',
};

class BookSearchResult {
  const BookSearchResult({
    required this.key,
    required this.title,
    this.author,
    this.year,
    this.totalPages,
    this.coverId,
    this.workKey,
    this.hardcoverId,
    this.coverUrl,
    this.genres = const <String>[],
    this.isFilipino = false,
    this.source = 'open_library',
  });

  final String key;
  final String title;
  final String? author;
  final int? year;
  final int? totalPages;
  final int? coverId;
  final String? workKey;
  final int? hardcoverId;
  final String? coverUrl;
  final List<String> genres;
  final bool isFilipino;
  final String source;

  Map<String, Object?> toJson() => <String, Object?>{
        'key': key,
        'title': title,
        'author': author,
        'year': year,
        'totalPages': totalPages,
        'coverId': coverId,
        'workKey': workKey,
        'hardcoverId': hardcoverId,
        'coverUrl': coverUrl,
        'genres': genres,
        'isFilipino': isFilipino,
        'source': source,
      };
}

class BookDescriptionResult {
  const BookDescriptionResult({
    required this.description,
    required this.source,
  });

  final String? description;
  final String? source;

  Map<String, Object?> toJson() => <String, Object?>{
        'description': description,
        'source': source,
      };
}

/// Validates Open Library work keys against one fixed shape (ADR-065).
bool isValidOpenLibraryWorkKey(String? workKey) {
  if (workKey == null) return false;
  return RegExp(r'^/works/OL[0-9]{1,12}W$').hasMatch(workKey);
}

/// Validates Hardcover cover URLs to prevent arbitrary host injection (ADR-066).
String? sanitizeHardcoverCoverUrl(String? rawUrl) {
  if (rawUrl == null || rawUrl.trim().isEmpty) return null;
  final uri = Uri.tryParse(rawUrl.trim());
  if (uri == null || uri.scheme != 'https') return null;
  final host = uri.host.toLowerCase();
  if (!allowedHardcoverImageHosts.contains(host)) return null;
  if (host == 'storage.googleapis.com' &&
      !uri.path.startsWith('/hardcover-')) {
    return null;
  }
  return uri.toString();
}

/// Maps free-text catalogue subjects to at most 3 canonical Chestlist genres (ADR-065).
List<String> mapSubjectsToCanonicalGenres(Iterable<String> rawSubjects) {
  final matched = <String>[];
  final rules = <String, List<String>>{
    'Romance': <String>['romance', 'love stor', 'chick lit', 'wattpad'],
    'Fantasy': <String>['fantasy', 'magic', 'wizard', 'mythology', 'fae'],
    'Sci-Fi': <String>['science fiction', 'sci-fi', 'dystopi', 'cyberpunk', 'space'],
    'Mystery': <String>['mystery', 'detective', 'whodunit'],
    'Thriller': <String>['thriller', 'suspense', 'crime'],
    'Young Adult': <String>['young adult', 'teen', 'coming of age', 'ya fiction'],
    'Historical': <String>['historical', 'history', 'world war'],
    'Classic': <String>['classic', 'literature'],
    'Filipiniana': <String>['philippine', 'filipino', 'tagalog', 'manila'],
    'Self-Help': <String>['self-help', 'personal growth', 'habits', 'productivity'],
    'Psychology': <String>['psychology', 'mental health', 'behavioral'],
    'Biography': <String>['biography', 'memoir', 'autobiography'],
    'Business': <String>['business', 'finance', 'economics', 'entrepreneur'],
    'Faith': <String>['christian', 'devotional', 'faith', 'religion', 'spirituality'],
    'Poetry': <String>['poetry', 'poems', 'verse'],
    'Non-Fiction': <String>['non-fiction', 'nonfiction', 'essay', 'journalism'],
    'Fiction': <String>['fiction', 'novel'],
  };

  for (final raw in rawSubjects) {
    final lower = raw.toLowerCase();
    for (final entry in rules.entries) {
      if (matched.contains(entry.key)) continue;
      if (entry.value.any(lower.contains)) {
        matched.add(entry.key);
        if (matched.length >= 3) return matched;
      }
    }
  }
  return matched;
}

bool isFilipinoBook({
  String? author,
  Iterable<String> languages = const <String>[],
  Iterable<String> subjects = const <String>[],
}) {
  if (author != null &&
      filipinoAuthorAllowlist.contains(author.trim().toLowerCase())) {
    return true;
  }
  for (final lang in languages) {
    final l = lang.trim().toLowerCase();
    if (l == 'tgl' || l == 'tl' || l == 'fil' || l == 'tagalog' || l == 'filipino') {
      return true;
    }
  }
  for (final sub in subjects) {
    final s = sub.toLowerCase();
    if (s.contains('philippine') || s.contains('tagalog') || s.contains('filipino')) {
      return true;
    }
  }
  return false;
}

/// Strips markdown/HTML links and trims Open Library / Hardcover descriptions to 1,200 chars (ADR-065).
String? cleanBookDescription(String? raw) {
  if (raw == null) return null;
  var text = raw
      .replaceAll(RegExp(r'<[^>]*>'), ' ')
      .replaceAll(RegExp(r'\[([^\]]+)\]\([^)]+\)'), r'$1')
      .replaceAll(RegExp(r'https?://\S+'), '')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
  if (text.isEmpty) return null;
  if (text.length > 1200) {
    text = '${text.substring(0, 1197).trimRight()}...';
  }
  return text;
}

String _normalizeKeyPart(String? value) {
  if (value == null) return '';
  return value
      .toLowerCase()
      .replaceAll(RegExp(r'[^a-z0-9\s]'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

/// Merges Open Library & Hardcover candidates without duplicating the same book,
/// then ranks exact-word matches, Filipino books, and exact titles first (ADR-066).
List<BookSearchResult> mergeAndRankBooks({
  required String query,
  required List<BookSearchResult> openLibrary,
  required List<BookSearchResult> hardcover,
  int limit = 10,
}) {
  final merged = <String, BookSearchResult>{};

  void upsert(BookSearchResult candidate) {
    final dedupeKey =
        '${_normalizeKeyPart(candidate.title)}::${_normalizeKeyPart(candidate.author)}';
    final existing = merged[dedupeKey];
    if (existing == null) {
      merged[dedupeKey] = candidate;
      return;
    }
    final combinedGenres = <String>{
      ...existing.genres,
      ...candidate.genres,
    }.take(5).toList();

    merged[dedupeKey] = BookSearchResult(
      key: existing.workKey ?? candidate.workKey ?? existing.key,
      title: existing.title.length >= candidate.title.length
          ? existing.title
          : candidate.title,
      author: existing.author ?? candidate.author,
      year: existing.year ?? candidate.year,
      totalPages: existing.totalPages ?? candidate.totalPages,
      coverId: existing.coverId ?? candidate.coverId,
      workKey: existing.workKey ?? candidate.workKey,
      hardcoverId: existing.hardcoverId ?? candidate.hardcoverId,
      coverUrl: existing.coverUrl ?? candidate.coverUrl,
      genres: combinedGenres,
      isFilipino: existing.isFilipino || candidate.isFilipino,
      source: existing.source == candidate.source ? existing.source : 'merged',
    );
  }

  for (final item in hardcover) {
    upsert(item);
  }
  for (final item in openLibrary) {
    upsert(item);
  }

  final normQuery = _normalizeKeyPart(query);
  final queryWords = normQuery.split(' ').where((w) => w.isNotEmpty).toList();

  int score(BookSearchResult book) {
    final normTitle = _normalizeKeyPart(book.title);
    final haystack = '$normTitle ${_normalizeKeyPart(book.author)}';
    var points = 0;

    final hasAllWords =
        queryWords.isNotEmpty && queryWords.every(haystack.contains);
    if (hasAllWords) points += 1000;
    if (book.isFilipino) points += 300;
    if (normTitle == normQuery) points += 200;
    if (normTitle.startsWith(normQuery) && normQuery.isNotEmpty) points += 80;
    if (book.coverId != null || book.coverUrl != null) points += 20;
    if (book.totalPages != null && book.totalPages! > 0) points += 10;
    return points;
  }

  final sorted = merged.values.toList()
    ..sort((a, b) {
      final cmp = score(b).compareTo(score(a));
      if (cmp != 0) return cmp;
      return a.title.toLowerCase().compareTo(b.title.toLowerCase());
    });

  return sorted.take(limit).toList();
}
