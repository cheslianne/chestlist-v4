library;

import 'js_compat.dart';
import 'pursuits.dart' show maxPages;

/// Book search and genres (ADR-065, ADR-066). Books are plain JSON rows with
/// the same keys the API answers with.

const List<String> bookGenres = <String>[
  'romance',
  'fantasy',
  'sci_fi',
  'mystery',
  'horror',
  'historical',
  'young_adult',
  'classics',
  'poetry',
  'comics',
  'self_help',
  'biography',
  'business',
  'faith',
  'study',
  'other_fiction',
  'other_nonfiction',
];

/// Most genres one book can carry.
const int maxBookGenres = 5;
const int _maxSuggestedGenres = 3;
const int maxReviewLength = 300;
const int _maxId = 2147483647;

/// The only shape a work key may take, so it is safe to put in an address.
final RegExp bookWorkKey = RegExp(r'^/works/OL\d{1,12}W$');

/// Covers are only ever loaded from Hardcover's own picture hosts.
final RegExp hardcoverCover = RegExp(
  r'^https://(assets\.hardcover\.app|storage\.googleapis\.com/hardcover)/[\w\-./%]{1,240}$',
);

/// Open Library subjects are free text, so each genre looks for the words
/// people really use.
final List<(String, RegExp)> _genreRules = <(String, RegExp)>[
  (
    'romance',
    RegExp(r'\bromance\b|\blove stor(y|ies)\b|man-woman relationships'),
  ),
  (
    'fantasy',
    RegExp(
      r'\bfantasy\b|\bfantastic fiction\b|\bwizards?\b|\bmagic\b|\bdragons?\b',
    ),
  ),
  (
    'sci_fi',
    RegExp(
      r'\bscience[- ]fiction\b|\bsci-?fi\b|\bdystopias?\b|\bdystopian\b|\bspace opera\b|\btime travel\b',
    ),
  ),
  (
    'mystery',
    RegExp(
      r'\bmystery\b|\bthrillers?\b|\bdetectives?\b|\bsuspense\b|\bcrime fiction\b|\bmurder\b',
    ),
  ),
  ('horror', RegExp(r'\bhorror\b|\bghost stories\b')),
  ('historical', RegExp(r'\bhistorical\b|\bworld history\b|^history$')),
  (
    'young_adult',
    RegExp(
      r'\byoung adult\b|\bjuvenile (fiction|literature)\b|\bteen(age)? fiction\b',
    ),
  ),
  ('classics', RegExp(r'\bclassics?\b|\bclassic literature\b')),
  ('poetry', RegExp(r'\bpoetry\b|\bpoems\b')),
  (
    'comics',
    RegExp(r'\bcomics?\b|\bgraphic novels?\b|\bmanga\b|\bwebtoons?\b'),
  ),
  (
    'self_help',
    RegExp(
      r'\bself[- ]help\b|\bself-actualization\b|\bself[- ]improvement\b|\bpersonal (growth|development)\b|\bhabits?\b',
    ),
  ),
  (
    'biography',
    RegExp(
      r'\bbiograph(y|ies|ical)\b|\bautobiograph(y|ies|ical)\b|\bmemoirs?\b',
    ),
  ),
  (
    'business',
    RegExp(
      r'\bbusiness\b|\bpersonal finance\b|\bfinance, personal\b|\binvest(ing|ments?)\b|\bentrepreneurs?(hip)?\b|\beconomics\b',
    ),
  ),
  (
    'faith',
    RegExp(
      r'\bchristian(ity)?\b|\bbible\b|\bspiritual(ity)?\b|\bdevotional\b|\bprayers?\b|\btheology\b',
    ),
  ),
  (
    'study',
    RegExp(
      r'\bcomputers?\b|\bprogramming\b|\bsoftware\b|\bmathematics\b|\btextbooks?\b|\bengineering\b|\bdata science\b',
    ),
  ),
];
final RegExp _nonFiction = RegExp(r'\bnon-?fiction\b');
final RegExp _fiction = RegExp(r'\bfiction\b');

/// Up to three genres for a book, the ones its subjects mention most first.
List<String> genresFromSubjects(Iterable<String> subjects) {
  final clean = <String>[for (final s in subjects) s.toLowerCase()];
  final counted = <(String, int)>[
    for (final (genre, rule) in _genreRules)
      if (clean.where(rule.hasMatch).length case final int n when n > 0)
        (genre, n),
  ];
  if (counted.isNotEmpty) {
    return <String>[
      for (final (genre, _) in stableSorted(
        counted,
        (a, b) => b.$2.compareTo(a.$2),
      ).take(_maxSuggestedGenres))
        genre,
    ];
  }
  if (clean.any(_nonFiction.hasMatch)) return <String>['other_nonfiction'];
  if (clean.any(_fiction.hasMatch)) return <String>['other_fiction'];
  return <String>[];
}

/// Well-known Filipino authors, for the many books neither catalogue marks as
/// Tagalog. Written the way [_plain] leaves a name.
const Set<String> _filipinoAuthors = <String>{
  'jonaxx',
  'bob ong',
  'lualhati bautista',
  'jose rizal',
  'f sionil jose',
  'ricky lee',
  'ricardo lee',
  'eros s atalia',
  'eros atalia',
  'amado v hernandez',
  'nick joaquin',
  'edgar calabia samar',
  'genoveva edroza matute',
  'liwayway a arceo',
  'liwayway arceo',
  'rogelio sicat',
  'edgardo m reyes',
  'efren abueg',
  'manix abrera',
  'pol medina jr',
  'budjette tan',
  'ambeth r ocampo',
  'ambeth ocampo',
  'marcelo santos iii',
  'maxinejiji',
  'haveyouseenthisgirl',
  'beeyotch',
  '4reuminct',
  'gwy saludes',
  'inksteady',
  'cecelib',
  'mina v esguerra',
  'carlos bulosan',
  'severino reyes',
  'juan miguel severo',
  'beverly w siy',
  'beverly siy',
  'rene o villanueva',
  'virgilio s almario',
  'virgilio almario',
  'ninotchka rosca',
};

/// ISO codes for Tagalog and Filipino.
const List<String> filipinoLanguageCodes = <String>['tl', 'tgl', 'fil'];

bool _byFilipino(List<String> authors) =>
    authors.any((a) => _filipinoAuthors.contains(_plain(a)));

/// A long list of languages means a book translated everywhere.
bool _inTagalog(List<String> languages) =>
    languages.length <= 3 && languages.any(filipinoLanguageCodes.contains);

int? _positive(Object? value, int max) =>
    value is int && value > 0 && value <= max ? value : null;

List<String> _strings(Object? value) =>
    value is List ? value.whereType<String>().toList() : const <String>[];

String _title(Object? value) =>
    value is String ? takeChars(value.trim(), 140) : '';

String? _authors(List<String> names) {
  final text = takeChars(names.take(2).join(', '), 100).trim();
  return text.isEmpty ? null : text;
}

/// Reads Open Library's search.json; anything malformed is skipped.
List<Json> parseOpenLibrarySearch(Object? payload) => <Json>[
      for (final doc in jsonRows(payload is Json ? payload['docs'] : null))
        if (doc['key'] is String && _title(doc['title']).isNotEmpty)
          <String, Object?>{
            'key': doc['key'],
            'title': _title(doc['title']),
            'author': _authors(_strings(doc['author_name'])),
            'year': _positive(doc['first_publish_year'], 9999),
            'totalPages': _positive(doc['number_of_pages_median'], maxPages),
            'coverId': _positive(doc['cover_i'], _maxId),
            'hardcoverId': null,
            'coverUrl': null,
            'genres': genresFromSubjects(_strings(doc['subject'])),
            if (_byFilipino(_strings(doc['author_name'])) ||
                _inTagalog(_strings(doc['language'])))
              'filipino': true,
          },
    ];

/// Reads Hardcover's search answer; anything malformed is skipped.
List<Json> parseHardcoverSearch(Object? payload) {
  Object? at = payload;
  for (final key in const <String>['data', 'search', 'results', 'hits']) {
    at = at is Json ? at[key] : null;
  }
  final books = <Json>[];
  for (final hit in jsonRows(at)) {
    final doc = hit['document'];
    if (doc is! Json) continue;
    final number = jsNumber(doc['id']);
    final id = number.isFinite && number == number.truncateToDouble()
        ? _positive(number.toInt(), _maxId)
        : null;
    final title = _title(doc['title']);
    if (id == null || title.isEmpty) continue;
    final image = doc['image'];
    final cover = image is Json ? image['url'] : null;
    books.add(<String, Object?>{
      'key': 'hardcover:$id',
      'title': title,
      'author': _authors(_strings(doc['author_names'])),
      'year': _positive(doc['release_year'], 9999),
      'totalPages': _positive(doc['pages'], maxPages),
      'coverId': null,
      'hardcoverId': id,
      'coverUrl':
          cover is String && hardcoverCover.hasMatch(cover) ? cover : null,
      'genres': genresFromSubjects(_strings(doc['genres'])),
      if (_byFilipino(_strings(doc['author_names']))) 'filipino': true,
    });
  }
  return books;
}

/// One list from both catalogues. Books with every typed word come first;
/// among those, Filipino books, then exact titles. The same book by the same
/// author is shown once, with each copy filling the other's gaps, and an
/// authorless copy of a title already listed is left out.
List<Json> mergeBookResults(
  String query,
  List<Json> openLibrary,
  List<Json> hardcover, {
  int max = 10,
}) {
  final longest = openLibrary.length > hardcover.length
      ? openLibrary.length
      : hardcover.length;
  final all = <Json>[
    for (var i = 0; i < longest; i += 1) ...<Json>[
      if (i < openLibrary.length) openLibrary[i],
      if (i < hardcover.length) hardcover[i],
    ],
  ];
  final merged = <Json>[];
  for (final book in <Json>[
    ...all.where((b) => b['author'] != null),
    ...all.where((b) => b['author'] == null),
  ]) {
    final same = findSameBook(
      merged,
      book.text('title'),
      book.textOrNull('author'),
    );
    if (same == null) {
      merged.add(<String, Object?>{...book});
      continue;
    }
    if (book['author'] == null) continue;
    // Keep an Open Library key when there is one: it is how descriptions are
    // found.
    if (bookWorkKey.hasMatch(book.text('key')) &&
        !bookWorkKey.hasMatch(same.text('key'))) {
      same['key'] = book['key'];
    }
    for (final key in const <String>[
      'year',
      'totalPages',
      'coverId',
      'hardcoverId',
      'coverUrl',
    ]) {
      same[key] ??= book[key];
    }
    if (same.texts('genres').isEmpty) same['genres'] = book['genres'];
    if (book.flag('filipino')) same['filipino'] = true;
  }

  final typed = _plain(query);
  final words = typed.split(' ').where((w) => w.isNotEmpty).toList();
  List<int> rank(Json book) {
    final title = book.text('title');
    final text = _plain('$title ${book.text('author')}');
    return <int>[
      words.where((w) => !text.contains(w)).length,
      book.flag('filipino') ? 0 : 1,
      _plain(title) == typed || _plainTitle(title) == typed ? 0 : 1,
      all.indexWhere((b) => b['key'] == book['key']),
    ];
  }

  return <Json>[
    for (final (_, book) in stableSorted(
      <(List<int>, Json)>[for (final book in merged) (rank(book), book)],
      (a, b) {
        for (var i = 0; i < a.$1.length; i += 1) {
          final order = a.$1[i].compareTo(b.$1[i]);
          if (order != 0) return order;
        }
        return 0;
      },
    ).take(max))
      book,
  ];
}

const int _maxDescription = 1200;

/// The description from an Open Library work, as plain text. Volunteers write
/// them in loose Markdown, often with source links and lists of other editions
/// after a dashed line.
String? parseWorkDescription(Object? payload) {
  final raw = payload is Json ? payload['description'] : null;
  final text = raw is Json ? raw['value'] : raw;
  if (text is! String) return null;
  final clean = text
      .replaceAll(RegExp(r'\r\n?'), '\n')
      .split(RegExp(r'\n\s*-{4,}'))
      .first
      .replaceAll(RegExp(r'^\s*\[[^\]]+\]:\s*\S+.*$', multiLine: true), '')
      .replaceAll(
        RegExp(
          r'\(?\[(source|description|publisher)[^\]]*\](\[[^\]]*\]|\([^)]*\))\)?',
          caseSensitive: false,
        ),
        '',
      )
      .replaceAllMapped(
        RegExp(r'\[([^\]]+)\](\[[^\]]*\]|\([^)]*\))'),
        (m) => m[1]!,
      )
      .replaceAll(RegExp(r'<[^>]+>'), '')
      .replaceAllMapped(
        RegExp(r'(\*\*|__|\*)(?=\S)([^*_\n]+?)\1'),
        (m) => m[2]!,
      )
      .replaceAll(RegExp(r'[ \t]+'), ' ')
      .replaceAll(RegExp(r' *\n *'), '\n')
      .replaceAll(RegExp(r'\n{3,}'), '\n\n')
      .trim();
  if (clean.isEmpty) return null;
  if (clean.length <= _maxDescription) return clean;
  final cut = clean.substring(0, _maxDescription);
  final end = <String>[
    '. ',
    '.\n',
    '! ',
    '? ',
  ].map(cut.lastIndexOf).reduce((a, b) => a > b ? a : b);
  if (end > _maxDescription / 2) return cut.substring(0, end + 1);
  final space = cut.lastIndexOf(' ');
  // Without any space only the last letter goes, as in apps/api.
  return '${cut.substring(0, space < 0 ? cut.length - 1 : space)}…';
}

/// A book with the same title and, when both are known, the same author.
Json? findSameBook(Iterable<Json> books, String title, String? author) {
  if (_plain(title).isEmpty) return null;
  final words = _authorWords(author).toSet();
  return books.where((book) {
    if (!_sameTitle(book.text('title'), title)) return false;
    final theirs = _authorWords(book.textOrNull('author'));
    return words.isEmpty || theirs.isEmpty || theirs.any(words.contains);
  }).firstOrNull;
}

/// Title without its subtitle, so "Atomic Habits: An Easy Way…" matches
/// "Atomic Habits".
String _plainTitle(String title) {
  final short = _plain(title.split(':').first);
  return short.isEmpty ? _plain(title) : short;
}

/// Same title, or one of them just leaves out the subtitle. Numbered subtitles
/// are volumes, so they count.
bool _sameTitle(String a, String b) {
  if (_plain(a) == _plain(b)) return true;
  if (_plainTitle(a) != _plainTitle(b)) return false;
  final subtitles = <String>[a, b]
      .map((t) => _plain(t.split(':').skip(1).join(' ')))
      .where((t) => t.isNotEmpty)
      .toList();
  return subtitles.length == 1 && !subtitles.single.contains(RegExp(r'\d'));
}

/// An author's names without initials, unless initials are all there is.
List<String> _authorWords(String? author) {
  final words =
      _plain(author ?? '').split(' ').where((w) => w.isNotEmpty).toList();
  final names = words.where((w) => w.length > 1).toList();
  return names.isEmpty ? words : names;
}

final RegExp _marks = RegExp(r'\p{M}', unicode: true);
final RegExp _notWords = RegExp(r'[^\p{L}\p{N}]+', unicode: true);

/// Lower case letters and numbers without accents, for comparing names.
String _plain(String text) => text
    .toLowerCase()
    .split('')
    .map((c) {
      final at = c.codeUnitAt(0) < 0xaa ? -1 : _accented.indexOf(c);
      return at < 0 ? c : _bare[at];
    })
    .join()
    .replaceAll(_marks, '')
    .replaceAll(_notWords, ' ')
    .trim();

// Dart has no Unicode decomposition, so these are the Latin letters it would
// split (U+00A0 to U+024F and U+1E00 to U+1EFF) and what is left of each.
const String _accented =
    'ª²³µ¹ºàáâãäåçèéêëìíîïñòóôõöùúûüýÿāăąćĉċčďēĕėęěĝğġģĥĩīĭįĵķĺ'
    'ļľńņňōŏőŕŗřśŝşšţťũūŭůűųŵŷźżžſơưǎǐǒǔǖǘǚǜǟǡǣǧǩǫǭǯǰǵǹǻǽǿȁȃȅȇȉ'
    'ȋȍȏȑȓȕȗșțȟȧȩȫȭȯȱȳḁḃḅḇḉḋḍḏḑḓḕḗḙḛḝḟḡḣḥḧḩḫḭḯḱḳḵḷḹḻḽḿṁṃṅṇṉṋṍṏṑ'
    'ṓṕṗṙṛṝṟṡṣṥṧṩṫṭṯṱṳṵṷṹṻṽṿẁẃẅẇẉẋẍẏẑẓẕẖẗẘẙẛạảấầẩẫậắằẳẵặẹẻẽếềểễ'
    'ệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ';
const String _bare =
    'a23μ1oaaaaaaceeeeiiiinooooouuuuyyaaaccccdeeeeegggghiiiijkl'
    'llnnnooorrrssssttuuuuuuwyzzzsouaiouuuuuaaægkooʒjgnaæøaaeei'
    'ioorruusthaeooooyabbbcdddddeeeeefghhhhhiikkkllllmmmnnnnooo'
    'opprrrrsssssttttuuuuuvvwwwwwxxyzzzhtwysaaaaaaaaaaaaeeeeeee'
    'eiioooooooooooouuuuuuuyyyy';
