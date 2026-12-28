import 'dart:convert';
import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

/// Parallel Deezer + iTunes PH music search, Apple Music PH trending feed, and
/// LRCLIB synced lyrics + chorus timestamp lookup (ADR-026).
class MusicCatalogService {
  MusicCatalogService({required http.Client client}) : _client = client;

  final http.Client _client;

  Future<List<SongTrack>> search(String rawQuery, {int limit = 8}) async {
    final query = rawQuery.trim();
    if (query.isEmpty) return const <SongTrack>[];

    final results = await Future.wait<List<SongTrack>>(<Future<List<SongTrack>>>[
      _searchDeezer(query).catchError((Object _) => <SongTrack>[]),
      _searchItunes(query).catchError((Object _) => <SongTrack>[]),
    ]);

    return deduplicateAndCapTracks(
      <SongTrack>[...results[0], ...results[1]],
      maxPerArtist: 2,
      limit: limit,
    );
  }

  Future<List<SongTrack>> _searchDeezer(String query) async {
    final uri = Uri.https('api.deezer.com', '/search', <String, String>{
      'q': query,
      'limit': '10',
    });
    final response =
        await _client.get(uri).timeout(const Duration(seconds: 7));
    if (response.statusCode != 200) return const <SongTrack>[];

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    final data = (decoded['data'] as List<dynamic>?) ?? const <dynamic>[];

    final tracks = <SongTrack>[];
    for (final item in data) {
      if (item is! Map<String, dynamic>) continue;
      final artist = (item['artist'] as Map<String, dynamic>?)?['name'] as String?;
      final title = item['title'] as String?;
      if (title == null || artist == null) continue;
      final album = item['album'] as Map<String, dynamic>?;
      final durationSec = (item['duration'] as num?)?.toInt();

      tracks.add(
        SongTrack(
          id: 'deezer:${item['id']}',
          title: title,
          artist: artist,
          album: album?['title'] as String?,
          artworkUrl: (album?['cover_medium'] ?? album?['cover']) as String?,
          previewUrl: (item['preview'] as String?)?.isNotEmpty == true
              ? item['preview'] as String
              : null,
          durationMs: durationSec == null ? null : durationSec * 1000,
          provider: 'deezer',
          externalUrl: item['link'] as String?,
        ),
      );
    }
    return tracks;
  }

  Future<List<SongTrack>> _searchItunes(String query) async {
    final uri = Uri.https('itunes.apple.com', '/search', <String, String>{
      'term': query,
      'country': 'PH',
      'entity': 'song',
      'limit': '10',
    });
    final response =
        await _client.get(uri).timeout(const Duration(seconds: 7));
    if (response.statusCode != 200) return const <SongTrack>[];

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    final items = (decoded['results'] as List<dynamic>?) ?? const <dynamic>[];

    final tracks = <SongTrack>[];
    for (final item in items) {
      if (item is! Map<String, dynamic>) continue;
      final title = item['trackName'] as String?;
      final artist = item['artistName'] as String?;
      if (title == null || artist == null) continue;

      tracks.add(
        SongTrack(
          id: 'itunes:${item['trackId']}',
          title: title,
          artist: artist,
          album: item['collectionName'] as String?,
          artworkUrl: item['artworkUrl100'] as String?,
          previewUrl: item['previewUrl'] as String?,
          durationMs: (item['trackTimeMillis'] as num?)?.toInt(),
          provider: 'itunes',
          externalUrl: item['trackViewUrl'] as String?,
        ),
      );
    }
    return tracks;
  }

  Future<List<SongTrack>> trendingPhilippines({int limit = 15}) async {
    final safeLimit = limit.clamp(1, 25);
    final uri = Uri.https(
      'rss.applemarketingtools.com',
      '/api/v2/ph/music/most-played/$safeLimit/songs.json',
    );
    final response =
        await _client.get(uri).timeout(const Duration(seconds: 7));
    if (response.statusCode != 200) return const <SongTrack>[];

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    final feed = decoded['feed'] as Map<String, dynamic>?;
    final results = (feed?['results'] as List<dynamic>?) ?? const <dynamic>[];

    return results.whereType<Map<String, dynamic>>().map((item) {
      return SongTrack(
        id: 'apple:${item['id']}',
        title: (item['name'] as String?) ?? '',
        artist: (item['artistName'] as String?) ?? '',
        artworkUrl: item['artworkUrl100'] as String?,
        provider: 'apple_music_ph',
        externalUrl: item['url'] as String?,
      );
    }).where((t) => t.title.isNotEmpty && t.artist.isNotEmpty).toList();
  }

  Future<Map<String, Object?>> fetchSyncedLyrics({
    required String title,
    required String artist,
  }) async {
    final uri = Uri.https('lrclib.net', '/api/get', <String, String>{
      'track_name': title,
      'artist_name': artist,
    });
    final response =
        await _client.get(uri).timeout(const Duration(seconds: 7));
    if (response.statusCode != 200) {
      return const <String, Object?>{
        'synced': false,
        'chorusStartMs': null,
        'lines': <Object?>[],
      };
    }

    final decoded = jsonDecode(response.body) as Map<String, dynamic>;
    final syncedLrc = decoded['syncedLyrics'] as String?;
    final lines = parseLrcLyrics(syncedLrc);
    return <String, Object?>{
      'synced': lines.isNotEmpty,
      'chorusStartMs': detectChorusStartMs(lines),
      'lines': lines.map((l) => l.toJson()).toList(),
    };
  }
}
