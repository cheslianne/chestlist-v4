/// Pure Dart 3 Music catalog & synced-lyrics helpers aligned with ADR-026 & ADR-038.
library;

class SongTrack {
  const SongTrack({
    required this.id,
    required this.title,
    required this.artist,
    this.album,
    this.artworkUrl,
    this.previewUrl,
    this.durationMs,
    required this.provider,
    this.externalUrl,
  });

  final String id;
  final String title;
  final String artist;
  final String? album;
  final String? artworkUrl;
  final String? previewUrl;
  final int? durationMs;
  final String provider;
  final String? externalUrl;

  Map<String, Object?> toJson() => <String, Object?>{
        'id': id,
        'title': title,
        'artist': artist,
        'album': album,
        'artworkUrl': artworkUrl,
        'previewUrl': previewUrl,
        'durationMs': durationMs,
        'provider': provider,
        'externalUrl': externalUrl,
      };
}

class SyncedLyricLine {
  const SyncedLyricLine({
    required this.timeMs,
    required this.text,
  });

  final int timeMs;
  final String text;

  Map<String, Object?> toJson() => <String, Object?>{
        'timeMs': timeMs,
        'text': text,
      };
}

/// Parses standard `[mm:ss.xx]` LRC synced lyrics cleanly into ordered lines.
List<SyncedLyricLine> parseLrcLyrics(String? lrcText) {
  if (lrcText == null || lrcText.trim().isEmpty) return const <SyncedLyricLine>[];

  final regex = RegExp(r'\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)');
  final lines = <SyncedLyricLine>[];

  for (final rawLine in lrcText.split('\n')) {
    final match = regex.firstMatch(rawLine.trim());
    if (match == null) continue;
    final mins = int.parse(match.group(1)!);
    final secs = int.parse(match.group(2)!);
    final fracStr = match.group(3) ?? '0';
    final millis = fracStr.length == 3
        ? int.parse(fracStr)
        : fracStr.length == 2
            ? int.parse(fracStr) * 10
            : int.parse(fracStr) * 100;
    final text = match.group(4)!.trim();
    if (text.isEmpty) continue;
    lines.add(
      SyncedLyricLine(
        timeMs: (mins * 60 + secs) * 1000 + millis,
        text: text,
      ),
    );
  }

  lines.sort((a, b) => a.timeMs.compareTo(b.timeMs));
  return lines;
}

/// Detects the most likely chorus start timestamp (ms) from repeated lyric lines (ADR-026).
int? detectChorusStartMs(List<SyncedLyricLine> lines) {
  if (lines.length < 4) return lines.isEmpty ? null : lines.first.timeMs;

  final normalizedCounts = <String, List<int>>{};
  for (final line in lines) {
    final key = line.text
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9\s]'), '')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (key.length < 10) continue;
    normalizedCounts.putIfAbsent(key, () => <int>[]).add(line.timeMs);
  }

  int? earliestRepeatedChorus;
  for (final timestamps in normalizedCounts.values) {
    if (timestamps.length >= 2) {
      final candidate = timestamps.first;
      // Prefer chorus starting after the intro (>= 20s) when available
      if (candidate >= 20000 &&
          (earliestRepeatedChorus == null || candidate < earliestRepeatedChorus)) {
        earliestRepeatedChorus = candidate;
      }
    }
  }

  if (earliestRepeatedChorus != null) return earliestRepeatedChorus;

  // Graceful fallback: ~30% into the track lyrics
  final fallbackIndex = (lines.length * 0.3).floor().clamp(0, lines.length - 1);
  return lines[fallbackIndex].timeMs;
}

/// Deduplicates song candidates and caps to at most 2 tracks per artist (ADR-026).
List<SongTrack> deduplicateAndCapTracks(
  Iterable<SongTrack> candidates, {
  int maxPerArtist = 2,
  int limit = 8,
}) {
  final seenTracks = <String>{};
  final artistCounts = <String, int>{};
  final result = <SongTrack>[];

  for (final track in candidates) {
    final normArtist = track.artist.trim().toLowerCase();
    final trackKey = '${track.title.trim().toLowerCase()}::$normArtist';
    if (seenTracks.contains(trackKey)) continue;

    final artistCount = artistCounts[normArtist] ?? 0;
    if (artistCount >= maxPerArtist) continue;

    seenTracks.add(trackKey);
    artistCounts[normArtist] = artistCount + 1;
    result.add(track);
    if (result.length >= limit) break;
  }

  return result;
}
