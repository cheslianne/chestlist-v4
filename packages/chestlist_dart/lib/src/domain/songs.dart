library;

import 'accents.dart';
import 'js_compat.dart';
import 'song_catalog.dart';

/// Song matching and picks. Songs and catalog hits are plain JSON rows with the
/// keys the API answers with.

String spotifySearchUrl(String title, String artist) =>
    'https://open.spotify.com/search/${Uri.encodeComponent('$title $artist'.trim())}';

final RegExp _versionNote = RegExp(
  r'\((?:feat\.?|ft\.?|featuring|with|remastered|official|single|version|deluxe)[^)]*\)',
  caseSensitive: false,
);
final RegExp _brackets = RegExp(r'\[[^\]]*\]');
final RegExp _guests =
    RegExp(r'\b(?:feat\.?|ft\.?|featuring)\b.*', caseSensitive: false);
final RegExp _notWords = RegExp(r'[^\p{L}\p{N}\s]', unicode: true);

/// A title or artist as it is compared: lower case, without accents, guests
/// and version notes.
String normalizeTrackText(String raw) => collapseSpaces(
      withoutAccents(raw)
          .toLowerCase()
          .replaceAll(_versionNote, ' ')
          .replaceAll(_brackets, ' ')
          .replaceAll(_guests, ' ')
          .replaceAll(_notWords, ' '),
    );

final RegExp _notTheSong = RegExp(
  r'\b(karaoke|instrumental|lullaby|music box|piano cover|acoustic cover|guitar cover|tribute|8-?bit|ringtone|in the style of|originally performed|made famous by|sped up|slowed|reverb|nightcore|cover version|backing track)\b',
  caseSensitive: false,
);

/// How many of [wanted]'s words are in [found], from 0 to 1. Null when it has
/// no word longer than one letter.
double? _shared(String wanted, String found) {
  final words = wanted.split(' ').where((w) => w.length > 1).toList();
  if (words.isEmpty) return null;
  final others = found.split(' ').toSet();
  return words.where(others.contains).length / words.length;
}

/// How well a catalog [hit] fits the song that was looked up.
int scoreLiveTrackMatch(String title, String artist, Json hit) {
  final wantTitle = normalizeTrackText(title);
  final wantArtist = normalizeTrackText(artist);
  final hitTitle = normalizeTrackText(hit.text('title'));
  final hitArtist = normalizeTrackText(hit.text('artist'));
  if (wantTitle.isEmpty || hitTitle.isEmpty) return -100;

  var score = hitTitle == wantTitle
      ? 50
      : hitTitle.startsWith(wantTitle) || wantTitle.startsWith(hitTitle)
          ? 34
          : switch (_shared(wantTitle, hitTitle)) {
              null => 0,
              >= 0.75 => 26,
              >= 0.5 => 12,
              _ => -35,
            };
  if (wantArtist.isNotEmpty && hitArtist.isNotEmpty) {
    if (hitArtist.contains(wantArtist) || wantArtist.contains(hitArtist)) {
      score += 45;
    } else {
      final shared = _shared(wantArtist, hitArtist) ?? 0;
      score += shared > 0 ? jsRound(shared * 30) : -40;
    }
  }
  final about = '${hit['title']} ${hit['artist']} ${hit['album']}';
  if (_notTheSong.hasMatch(about) && !_notTheSong.hasMatch('$title $artist')) {
    score -= 90;
  }
  return hit.filled('previewUrl') == null ? score : score + 32;
}

/// The best hit that scores at least [minScore].
Json? pickBestLiveTrackMatch(
  String title,
  String artist,
  Iterable<Json> hits, [
  int minScore = 35,
]) {
  Json? best;
  var bestScore = minScore - 1;
  for (final hit in hits) {
    final score = scoreLiveTrackMatch(title, artist, hit);
    if (score > bestScore) {
      bestScore = score;
      best = hit;
    }
  }
  return best;
}

Set<String> _titles(Iterable<String> titles) =>
    titles.map(normalizeTrackText).where((t) => t.isNotEmpty).toSet();

/// Songs from the hand-picked list for a diary entry. The entry's mood and
/// words decide; the person's taste only settles ties.
List<Json> pickCuratedRealSongs({
  required String mood,
  String? energy,
  String content = '',
  List<String> themes = const <String>[],
  String languagePreference = 'All',
  String? detectedLanguage,
  int limit = 6,
  List<String> favoriteArtists = const <String>[],
  List<String> favoriteGenres = const <String>[],
  List<Json> likedSongs = const <Json>[],
  List<Json> dislikedSongs = const <Json>[],
  List<String> excludeTitles = const <String>[],
}) {
  final mixed = languagePreference == 'All' || languagePreference == 'Mixed';
  final opmFirst = languagePreference == 'OPM' ||
      (mixed &&
          (detectedLanguage == 'Tagalog' || detectedLanguage == 'Taglish'));
  final artists = _titles(favoriteArtists);
  final likedArtists = _titles(likedSongs.map((s) => s.text('artist')));
  final genres = <String>[
    for (final genre in favoriteGenres)
      if (genre.trim().isNotEmpty) genre.toLowerCase().trim(),
  ];
  final keywords = withoutAccents('$content ${themes.join(' ')}')
      .toLowerCase()
      .replaceAll(_notWords, ' ')
      .split(RegExp(r'\s+'))
      .where((w) => w.length >= 4)
      .toList();

  final inLanguage = curatedSongs
      .where((s) =>
          mixed ||
          s['language'] == languagePreference ||
          (languagePreference == 'Western' && s['language'] == 'English'))
      .toList();
  List<Json> without(List<Json> songs, Set<String> titles) => songs
      .where((s) => !titles.contains(normalizeTrackText(s.text('title'))))
      .toList();
  final wanted =
      without(inLanguage, _titles(dislikedSongs.map((s) => s.text('title'))));
  final fresh = without(wanted, _titles(excludeTitles));
  final enough = limit < inLanguage.length ? limit : inLanguage.length;

  int score(Json song) {
    final moods = song.texts('moods');
    final language = song.text('language');
    final story = '${song['title']} ${song['whyItFits']}'.toLowerCase();
    final hits = keywords.where(story.contains).length;
    final artist = normalizeTrackText(song.text('artist'));
    bool isOneOf(Set<String> names) =>
        names.any((n) => artist.contains(n) || n.contains(artist));
    bool likes(List<String> words) =>
        genres.any((g) => words.any((w) => g.contains(w)));
    final about = '${song['whyItFits']} $language'.toLowerCase();
    return (moods.contains(mood) ? 35 : 0) +
        (moods.first == mood ? 10 : 0) +
        (energy != null && song['energy'] == energy ? 8 : 0) +
        (hits > 4 ? 28 : hits * 7) +
        (opmFirst && language == 'OPM' ? 4 : 0) +
        (isOneOf(artists) ? 6 : 0) +
        (isOneOf(likedArtists) ? 3 : 0) +
        (genres.any((g) => about.contains(g.split('/').first.trim())) ? 3 : 0) +
        (switch (language) {
          'Korean' => likes(const <String>['k-pop', 'k-r&b', 'k-drama']),
          'Chinese' => likes(const <String>['mando', 'c-pop', 'c-indie']),
          'Japanese' => likes(const <String>['j-pop', 'city pop']),
          _ => false,
        }
            ? 3
            : 0);
  }

  final scored = <(Json, int)>[
    for (final song in fresh.length >= enough ? fresh : wanted)
      (song, score(song)),
  ];
  final ranked = <Json>[
    for (final (song, _)
        in stableSorted(scored, (a, b) => b.$2.compareTo(a.$2)))
      song,
  ];
  if (!mixed) return ranked.take(limit).toList();

  // One from each language in turn, three rounds, then whatever is left.
  final byLanguage = <List<Json>>[
    for (final languages in const <List<String>>[
      <String>['OPM'],
      <String>['Western', 'English'],
      <String>['Korean'],
      <String>['Chinese'],
      <String>['Japanese'],
    ])
      ranked.where((s) => languages.contains(s['language'])).toList(),
  ];
  return <Json>{
    for (var round = 0; round < 3; round += 1)
      for (final songs in byLanguage)
        if (round < songs.length) songs[round],
    ...ranked,
  }.take(limit).toList();
}
