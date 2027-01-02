import 'dart:convert';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import '../http/json.dart';
import '../security/crypto.dart';
import 'remembered.dart';

const Duration _day = Duration(days: 1);

/// A song that was looked up. [checked] is false when no catalog could answer,
/// which says nothing about whether the song exists.
typedef TrackLookup = ({Json? hit, bool checked});

/// Songs, charts and lyrics from public music sites (ADR-026, ADR-038). Only
/// song names are ever sent. A site that fails counts as having no answer.
/// Nothing is looked up when NODE_ENV is `test`.
class MusicCatalog {
  MusicCatalog(this._config, this._client);

  final ServerConfig _config;
  final http.Client _client;

  bool get isOn => _config.nodeEnv != 'test';
  bool get _hasLastfm => isOn && _config.lastfmApiKey.isNotEmpty;

  /// The JSON answer, or null for any problem.
  Future<Object?> _get(
    Uri url,
    Duration timeout, {
    Map<String, String>? headers,
  }) async {
    try {
      final response =
          await _client.get(url, headers: headers).timeout(timeout);
      return response.statusCode == 200
          ? decodeJson(utf8.decode(response.bodyBytes))
          : null;
    } on Exception {
      return null;
    }
  }

  // Deezer and iTunes ------------------------------------------------------------

  final Kept<Json> _tracks = Kept<Json>(life: _day, max: 600);

  /// When iTunes was asked in the last minute. Apple refuses after about
  /// twenty searches a minute.
  final List<DateTime> _itunesCalls = <DateTime>[];

  bool _mayAskItunes() {
    final now = DateTime.now();
    _itunesCalls
        .removeWhere((at) => now.difference(at) > const Duration(minutes: 1));
    if (_itunesCalls.length >= 18) return false;
    _itunesCalls.add(now);
    return true;
  }

  Future<List<Json>?> _itunes(
    String query,
    int limit, {
    String country = 'PH',
    Duration timeout = const Duration(milliseconds: 1800),
  }) async {
    if (!_mayAskItunes()) return null;
    final answer = await _get(
      Uri.https('itunes.apple.com', '/search', <String, String>{
        'media': 'music',
        'entity': 'song',
        'country': country,
        'limit': '$limit',
        'term': query,
      }),
      timeout,
    );
    if (answer is! Json) return null;
    return <Json>[
      for (final song in answer.rows('results'))
        if ((song.filled('trackName'), song.filled('artistName'))
            case (final String title, final String artist))
          _hit(
            provider: 'itunes',
            id: song['trackId'],
            title: title,
            artist: artist,
            album: song.filled('collectionName'),
            durationMs: _length(song['trackTimeMillis'], 210000),
            previewUrl: song['previewUrl'],
            artworkUrl: song['artworkUrl100'],
            externalUrl: song['trackViewUrl'],
          ),
    ];
  }

  Future<List<Json>?> _deezer(
    String query,
    int limit, {
    Duration timeout = const Duration(milliseconds: 1800),
  }) async {
    final answer = await _get(
      Uri.https('api.deezer.com', '/search',
          <String, String>{'limit': '$limit', 'q': query}),
      timeout,
    );
    // Deezer says that its limit was reached with a 200.
    if (answer is! Json || answer['error'] != null) return null;
    Json inside(Json song, String key) =>
        jsonRows(<Object?>[song[key]]).firstOrNull ?? const <String, Object?>{};
    return <Json>[
      for (final song in answer.rows('data'))
        if ((song.filled('title'), inside(song, 'artist').filled('name'))
            case (final String title, final String artist))
          _hit(
            provider: 'deezer',
            id: song['id'],
            title: title,
            artist: artist,
            album: inside(song, 'album').filled('title'),
            durationMs: _length(song['duration'], 210) * 1000,
            previewUrl: song['preview'],
            artworkUrl: inside(song, 'album')['cover_medium'],
            externalUrl: song['link'],
          ),
    ];
  }

  static num _length(Object? value, num fallback) {
    final length = jsNumber(value);
    return length.isNaN || length == 0 ? fallback : length;
  }

  static Json _hit({
    required String provider,
    required Object? id,
    required String title,
    required String artist,
    required String? album,
    required num durationMs,
    required Object? previewUrl,
    required Object? artworkUrl,
    required Object? externalUrl,
  }) =>
      <String, Object?>{
        'provider': provider,
        'id': '$provider-${id ?? newUuid()}',
        'title': title,
        'artist': artist,
        'album': album ?? 'Single',
        'durationMs': durationMs,
        'previewUrl':
            previewUrl is String && previewUrl.isNotEmpty ? previewUrl : null,
        'artworkUrl': artworkUrl is String ? artworkUrl : null,
        'externalUrl': externalUrl is String
            ? externalUrl
            : spotifySearchUrl(title, artist),
      };

  static final RegExp _guests = RegExp(
    r'\s*(?:feat\.?|ft\.?|featuring|with|&|,|x)\s+.*',
    caseSensitive: false,
  );

  /// Looks a song up on Deezer, and on iTunes when Deezer has nothing that can
  /// be played. [patient] waits longer and looks at more results.
  Future<TrackLookup> find(
    String title,
    String artist, {
    String? language,
    bool patient = false,
  }) async {
    if (!isOn) return (hit: null, checked: false);
    final main = artist.replaceFirst(_guests, '').trim();
    final singer = main.isEmpty ? artist.trim() : main;
    final tidy = normalizeTrackText(title);
    final key = '${tidy.isEmpty ? title.trim() : tidy}'
        '::${normalizeTrackText(singer)}';
    final known = _tracks[key]?.value;
    if (known != null && (known['previewUrl'] != null || !patient)) {
      return (hit: known, checked: true);
    }

    final name = title.replaceAll(RegExp(r'\s*\([^)]*\)'), '').trim();
    final query = '$name $singer'.trim();
    final limit = patient ? 8 : 5;
    final timeout = Duration(milliseconds: patient ? 3200 : 1800);
    final hits = <Json>[];
    Json? pick() =>
        pickBestLiveTrackMatch(
            title, singer, hits.where((h) => h['previewUrl'] != null), 28) ??
        pickBestLiveTrackMatch(title, singer, hits, 28);

    final deezer = await _deezer(query, limit, timeout: timeout);
    hits.addAll(deezer ?? const <Json>[]);
    var best = pick();
    List<Json>? itunes;
    if (best?['previewUrl'] == null) {
      const inUsStore = <String>{'Korean', 'Chinese', 'Japanese'};
      itunes = await _itunes(query, limit,
          country: inUsStore.contains(language) ? 'US' : 'PH',
          timeout: timeout);
      if (itunes != null) {
        hits.addAll(itunes);
        best = pick();
      }
    }
    if (best != null) _tracks[key] = best;
    return (hit: best, checked: deezer != null || itunes != null);
  }

  /// Songs for a typed search, without repeats.
  Future<List<Json>> search(String query, [int limit = 10]) async {
    if (!isOn) return const <Json>[];
    final (itunes, deezer) = await (
      _itunes(query, limit),
      _deezer(query, limit < 8 ? limit : 8)
    ).wait;
    final seen = <String>{};
    return <Json>[...?itunes, ...?deezer]
        .where((hit) => seen.add('${normalizeTrackText(hit.text('title'))}'
            '::${normalizeTrackText(hit.text('artist'))}'))
        .take(limit)
        .toList();
  }

  // Last.fm ------------------------------------------------------------------------

  final Kept<List<Json>> _pools = Kept<List<Json>>(life: _day);

  Future<List<Json>> _lastfm(Map<String, String> ask) async {
    final key = encodeJson(ask);
    final known = _pools[key];
    if (known != null) return known.value;
    final answer = await _get(
      Uri.https('ws.audioscrobbler.com', '/2.0/', <String, String>{
        ...ask,
        'api_key': _config.lastfmApiKey,
        'format': 'json',
      }),
      const Duration(milliseconds: 1200),
    );
    return answer == null
        ? const <Json>[]
        : _pools[key] = parseLastfmTracks(answer);
  }

  /// What listeners play: the top songs of each tag, and songs close to [like].
  Future<List<List<Json>>> pools(List<String> tags, List<Json> like) =>
      Future.wait(<Future<List<Json>>>[
        if (_hasLastfm) ...<Future<List<Json>>>[
          for (final tag in tags)
            _lastfm(<String, String>{
              'method': 'tag.gettoptracks',
              'tag': tag,
              'limit': '30',
            }),
          for (final song in like)
            _lastfm(<String, String>{
              'method': 'track.getsimilar',
              'track': song.text('title'),
              'artist': song.text('artist'),
              'autocorrect': '1',
              'limit': '15',
            }),
        ],
      ]);

  // Charts -------------------------------------------------------------------------

  late final Remembered<List<Json>> _trending = Remembered<List<Json>>(
    (_) => _loadTrending(),
    life: const Duration(hours: 6),
    worthKeeping: (songs) => songs.isNotEmpty,
  );

  /// The Philippines' top songs this week.
  Future<List<Json>> trending() async =>
      isOn ? _trending('ph') : const <Json>[];

  Future<List<Json>> _loadTrending() async {
    const timeout = Duration(milliseconds: 2500);
    final songs = parseAppleChartFeed(await _get(
      Uri.https('rss.marketingtools.apple.com',
          '/api/v2/ph/music/most-played/50/songs.json'),
      timeout,
    ));
    if (songs.isEmpty) return songs;
    final previews = parseItunesLookup(await _get(
      Uri.https('itunes.apple.com', '/lookup', <String, String>{
        'country': 'PH',
        'entity': 'song',
        'id': songs.map((s) => s['appleId']).join(','),
      }),
      timeout,
    ));
    return <Json>[
      for (final song in songs)
        <String, Object?>{
          ...song,
          'previewUrl': null,
          'durationMs': null,
          'album': null,
          ...?previews[song['appleId']],
        },
    ];
  }

  // Lyrics -------------------------------------------------------------------------

  static const Json _noLyrics = <String, Object?>{
    'synced': false,
    'lines': <Object?>[],
    'durationSec': null,
    'source': 'none',
  };
  final Kept<Json> _lyrics = Kept<Json>(life: _day, max: 400);

  /// Lyrics from LRCLIB, with times when it has them.
  Future<Json> lyrics(String title, String artist, String album) async {
    if (!isOn) return _noLyrics;
    final key = '${normalizeTrackText(title)}::${normalizeTrackText(artist)}';
    return _lyrics[key]?.value ??
        (_lyrics[key] = await _exactLyrics(title, artist, album) ??
            await _closestLyrics(title, artist) ??
            _noLyrics);
  }

  Future<Object?> _lrclib(String path, Map<String, String> query, int ms) =>
      _get(
        Uri.https('lrclib.net', path, query),
        Duration(milliseconds: ms),
        headers: const <String, String>{
          'user-agent': 'Chestlist/4.0 (Personal Diary Music Companion)',
        },
      );

  Future<Json?> _exactLyrics(String title, String artist, String album) async {
    final answer = await _lrclib(
      '/api/get',
      <String, String>{
        'track_name': title,
        'artist_name': artist,
        if (album.isNotEmpty && album.toLowerCase() != 'single')
          'album_name': album,
      },
      2400,
    );
    return answer is Json ? _readLyrics(answer) : null;
  }

  Future<Json?> _closestLyrics(String title, String artist) async {
    String tidy(String text) {
      final clean = normalizeTrackText(text);
      return clean.isEmpty ? text : clean;
    }

    final wantTitle = tidy(title);
    final wantArtist = tidy(artist);
    final answer = await _lrclib('/api/search',
        <String, String>{'q': '$wantTitle $wantArtist'.trim()}, 2600);
    int score(Json song) {
      final name = normalizeTrackText(song.text('trackName'));
      final by = normalizeTrackText(song.text('artistName'));
      bool close(String a, String b) => a.contains(b) || b.contains(a);
      return (name == wantTitle
              ? 40
              : close(name, wantTitle)
                  ? 20
                  : 0) +
          (close(by, wantArtist) ? 35 : 0) +
          (song.filled('syncedLyrics') != null
              ? 15
              : song.filled('plainLyrics') != null
                  ? 5
                  : 0);
    }

    final scored = <(Json, int)>[
      for (final song in jsonRows(answer))
        if (score(song) case final int points when points >= 25) (song, points),
    ];
    for (final (song, _)
        in stableSorted(scored, (a, b) => b.$2.compareTo(a.$2))) {
      final found = _readLyrics(song);
      if (found != null) return found;
    }
    return null;
  }

  static Json? _readLyrics(Json song) {
    String words(String key) =>
        song[key] is String ? song.text(key).trim() : '';
    final synced = parseSyncedLyrics(words('syncedLyrics'));
    final lines =
        synced.isNotEmpty ? synced : parsePlainLyrics(words('plainLyrics'));
    if (lines.isEmpty) return null;
    final length = song.numOrNull('duration') ?? 0;
    return <String, Object?>{
      'synced': synced.isNotEmpty,
      'lines': lines,
      'durationSec': length > 0 ? jsRound(length) : null,
      'source': 'lrclib',
    };
  }
}
