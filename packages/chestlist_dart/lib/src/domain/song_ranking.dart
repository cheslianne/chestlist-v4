library;

import 'dart:math';

import 'js_compat.dart';
import 'songs.dart';

/// Song recommendation ranking: how well the AI thought a song fits, whether
/// real listeners play it, and the person's own likes, skips and dislikes.

final RegExp _guests = RegExp(
  r',|\b(?:feat|ft|featuring)\.?| (?:&|x|with) ',
  caseSensitive: false,
);

/// The main artist, so "IV of Spades ft. X" is "iv of spades".
String artistKey(String artist) {
  final main = artist.replaceAll(RegExp(r'\s+'), ' ').split(_guests).first;
  return normalizeTrackText(main.isEmpty ? artist : main);
}

String songKey(String title, String artist) =>
    '${normalizeTrackText(title)}::${artistKey(artist)}';

typedef TasteSignals = ({
  Map<String, double> likedArtists,
  Map<String, double> dislikedArtists,
  Set<String> dislikedSongs,
});

/// Turns saved reactions into a weight per artist for the current mood.
TasteSignals buildTasteSignals({
  required String mood,
  List<Json> likedSongs = const <Json>[],
  List<Json> dislikedSongs = const <Json>[],
  List<Json> skippedSongs = const <Json>[],
  List<String> favoriteArtists = const <String>[],
  List<String> topArtists = const <String>[],
  List<Json> topTracks = const <Json>[],
}) {
  final liked = <String, double>{};
  final disliked = <String, double>{};
  void add(Map<String, double> to, String artist, double weight) {
    final key = artistKey(artist);
    if (key.isNotEmpty) to[key] = (to[key] ?? 0) + weight;
  }

  for (final song in likedSongs) {
    final sameMood = song.filled('mood')?.toLowerCase() == mood.toLowerCase();
    add(liked, song.text('artist'), sameMood ? 1.75 : 1);
  }
  for (final artist in favoriteArtists) {
    add(liked, artist, 0.6);
  }
  for (final (place, artist) in topArtists.indexed) {
    add(liked, artist, place < 10 ? 1.2 : 0.45);
  }
  for (final track in topTracks) {
    add(liked, track.text('artist'), 0.3);
  }
  for (final song in dislikedSongs) {
    add(disliked, song.text('artist'), 1);
  }
  for (final song in skippedSongs) {
    add(disliked, song.text('artist'), 0.25);
  }
  return (
    likedArtists: liked,
    dislikedArtists: disliked,
    dislikedSongs: <String>{
      for (final song in dislikedSongs)
        songKey(song.text('title'), song.text('artist')),
    },
  );
}

/// [song] has `title`, `artist`, `origin` (`ai` or `curated`), `aiRank`,
/// `fromListeningPool` and `hasPreview`. Null means never show it.
double? scoreSong(Json song, TasteSignals taste) {
  final artist = artistKey(song.text('artist'));
  if (taste.dislikedSongs
      .contains(songKey(song.text('title'), song.text('artist')))) {
    return null;
  }
  var score = 3.0;
  if (song['origin'] == 'ai') {
    score = 10 - min(song.numOrNull('aiRank') ?? 11, 11) * 0.6;
    if (song.flag('fromListeningPool')) score += 1.5;
  }
  // Taste moves a song up about one place; it never beats a clearly better fit.
  score += min(1, (taste.likedArtists[artist] ?? 0) * 0.5);
  score -= min(6, (taste.dislikedArtists[artist] ?? 0) * 2.5);
  if (song.flag('hasPreview')) score += 0.4;
  return score;
}

/// Best first, with at most [maxPerArtist] of one artist unless nothing else
/// is left.
List<Json> rankSongs(
  List<Json> songs,
  TasteSignals taste, {
  int limit = 6,
  int maxPerArtist = 2,
}) {
  final scored = <(Json, double)>[
    for (final song in songs)
      if (scoreSong(song, taste) case final double score) (song, score),
  ];
  final out = <Json>[];
  final extra = <Json>[];
  final seen = <String>{};
  final perArtist = <String, int>{};
  for (final (song, _)
      in stableSorted(scored, (a, b) => b.$2.compareTo(a.$2))) {
    if (!seen.add(songKey(song.text('title'), song.text('artist')))) continue;
    final artist = artistKey(song.text('artist'));
    final shown = perArtist[artist] ?? 0;
    if (shown >= maxPerArtist) {
      extra.add(song);
    } else {
      perArtist[artist] = shown + 1;
      out.add(song);
    }
  }
  return out.followedBy(extra).take(limit).toList();
}

const Map<String, List<String>> _moodTags = <String, List<String>>{
  'Happy': <String>['happy', 'feel good'],
  'Calm': <String>['chill', 'calm'],
  'Excited': <String>['upbeat', 'energetic'],
  'Grateful': <String>['feel good', 'uplifting'],
  'Inspired': <String>['uplifting', 'motivation'],
  'Tired': <String>['mellow', 'sleepy'],
  'Anxious': <String>['calming', 'soothing'],
  'Sad': <String>['sad', 'melancholy'],
  'Frustrated': <String>['angsty', 'cathartic'],
  'Yearning': <String>['longing', 'love songs'],
};
const Map<String, List<String>> _languageTags = <String, List<String>>{
  'OPM': <String>['opm', 'filipino'],
  'Korean': <String>['k-indie', 'korean ballad'],
  'Chinese': <String>['mandopop', 'chinese'],
  'Japanese': <String>['j-pop', 'japanese'],
};

/// The Last.fm tags to take songs from.
List<String> listeningPoolTags({
  required String mood,
  required String languagePreference,
  String? energy,
}) =>
    _languageTags[languagePreference] ??
    <String>{
      ...?_moodTags[mood],
      if (!_moodTags.containsKey(mood)) 'chill',
      if (languagePreference == 'All' || languagePreference == 'Mixed') 'opm',
      if (energy == 'low') 'mellow',
    }.take(3).toList();

/// Last.fm's top or similar tracks as `{title, artist}`.
List<Json> parseLastfmTracks(Object? json) {
  Object? tracksIn(String key) {
    final holder = json is Map ? json[key] : null;
    return holder is Map ? holder['track'] : null;
  }

  final raw = tracksIn('tracks') ?? tracksIn('similartracks');
  String clean(Object? value) => value is String ? value.trim() : '';
  return <Json>[
    for (final track in jsonRows(raw is List ? raw : <Object?>[raw]))
      if ((
        clean(track['name']),
        clean(switch (track['artist']) {
          {'name': final String name} => name,
          final other => other,
        }),
      )
          case (final title, final artist)
          when title.isNotEmpty && artist.isNotEmpty)
        <String, Object?>{'title': title, 'artist': artist},
  ];
}

/// Joins pools, taking from each in turn, without repeats or blocked songs.
List<Json> buildListeningPool(
  List<List<Json>> pools,
  Set<String> blockedSongs,
  Set<String> blockedTitles, [
  int maxSize = 45,
]) {
  final out = <Json>[];
  final seen = <String>{...blockedSongs};
  final longest = pools.fold(0, (most, pool) => max(most, pool.length));
  for (var i = 0; i < longest; i += 1) {
    for (final pool in pools) {
      if (i >= pool.length) continue;
      if (out.length >= maxSize) return out;
      final title = pool[i].text('title');
      if (blockedTitles.contains(normalizeTrackText(title))) continue;
      if (seen.add(songKey(title, pool[i].text('artist')))) out.add(pool[i]);
    }
  }
  return out;
}
