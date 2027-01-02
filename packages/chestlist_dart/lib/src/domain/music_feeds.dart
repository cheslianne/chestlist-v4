library;

import 'js_compat.dart';

/// Reads Apple's charts and LRCLIB's lyrics.

/// The language of a song from Apple's genre names; `Global` when they do not
/// say.
String languageFromAppleGenres(Iterable<String> genres) {
  final names = genres.map((g) => g.toLowerCase()).toList();
  bool any(List<String> words) =>
      names.any((name) => words.any((word) => name.contains(word)));
  if (any(const <String>['opm', 'pinoy', 'filipino'])) return 'OPM';
  if (any(const <String>['k-pop', 'korean'])) return 'Korean';
  if (any(const <String>['j-pop', 'anime', 'japanese'])) return 'Japanese';
  if (any(const <String>['mandopop', 'c-pop', 'chinese'])) return 'Chinese';
  return 'Global';
}

String? _textIn(Json row, String key) =>
    row[key] is String ? row.text(key) : null;

/// Apple's Top Songs feed.
List<Json> parseAppleChartFeed(Object? json) {
  final feed = json is Map ? json['feed'] : null;
  final songs = jsonRows(feed is Map ? feed['results'] : null).where((s) =>
      s['id'] is String && s['name'] is String && s['artistName'] is String);
  return <Json>[
    for (final (place, song) in songs.indexed)
      <String, Object?>{
        'rank': place + 1,
        'appleId': song['id'],
        'title': song.text('name').trim(),
        'artist': song.text('artistName').trim(),
        'language': languageFromAppleGenres(<String>[
          for (final genre in song.rows('genres'))
            if (genre['name'] case final String name) name,
        ]),
        'artworkUrl': _textIn(song, 'artworkUrl100'),
        'url': _textIn(song, 'url'),
      },
  ];
}

/// Previews from Apple's lookup, by Apple id.
Map<String, Json> parseItunesLookup(Object? json) => <String, Json>{
      for (final song in jsonRows(json is Map ? json['results'] : null))
        if (song['trackId'] is num)
          song.text('trackId'): <String, Object?>{
            'previewUrl':
                song['previewUrl'] is String ? song.filled('previewUrl') : null,
            'durationMs': song.numOrNull('trackTimeMillis'),
            'album': _textIn(song, 'collectionName'),
          },
    };

const int _maxLines = 260;
final RegExp _lineBreak = RegExp(r'\r?\n');
final RegExp _time = RegExp(r'\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]');
final RegExp _about =
    RegExp(r'^\[(?:ar|ti|al|by|offset|re|ve|length):', caseSensitive: false);
final RegExp _onlyNotes = RegExp(r'^[\u266a\u266b♪♫\s.-]+$');
final RegExp _partName = RegExp(
  r'^\[(?:verse|chorus|bridge|intro|outro|pre-chorus)[^\]]*\]$',
  caseSensitive: false,
);

/// Lyrics with times (`[mm:ss.xx] words`) as `{timeSec, text}`, in order.
List<Json> parseSyncedLyrics(String lyrics) {
  final lines = <Json>[];
  for (final raw in lyrics.split(_lineBreak)) {
    final line = raw.trim();
    if (line.isEmpty || _about.hasMatch(line)) continue;
    final text = collapseSpaces(line.replaceAll(_time, ''));
    if (text.isEmpty || _onlyNotes.hasMatch(text)) continue;
    final times = <num?>[
      for (final m in _time.allMatches(line))
        jsRound((int.parse(m[1]!) * 60 +
                    int.parse(m[2]!) +
                    double.parse('0.${m[3] ?? '0'}')) *
                10) /
            10,
    ];
    for (final time in times.isEmpty ? const <num?>[null] : times) {
      lines.add(<String, Object?>{'timeSec': time, 'text': text});
    }
  }
  num at(Json line) => line.numOrNull('timeSec') ?? 99999;
  return stableSorted(lines, (a, b) => at(a).compareTo(at(b)))
      .take(_maxLines)
      .toList();
}

/// Lyrics without times, one row per line.
List<Json> parsePlainLyrics(String lyrics) => lyrics
    .split(_lineBreak)
    .map(collapseSpaces)
    .where((line) => line.isNotEmpty && !_partName.hasMatch(line))
    .take(_maxLines)
    .map((line) => <String, Object?>{'timeSec': null, 'text': line})
    .toList();
