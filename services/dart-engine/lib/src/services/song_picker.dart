import 'package:chestlist_dart/chestlist_dart.dart';

import '../http/json.dart';
import '../security/crypto.dart';
import 'ai_json_service.dart';
import 'music_catalog.dart';
import 'remembered.dart';

const List<String> songScopes = <String>[
  'All',
  'Mixed',
  'OPM',
  'Western',
  'Korean',
  'Chinese',
  'Japanese',
];
const List<String> _languages = <String>[
  'OPM',
  'English',
  'Western',
  'Korean',
  'Chinese',
  'Japanese',
  'Global',
];
const List<String> _coverColors = <String>[
  '#D9C5CE',
  '#EBD3C5',
  '#D2DCE2',
  '#D6E2CE',
  '#EFE0CA',
  '#DFD2E3',
];
const int _asked = 12;
const int _shown = 6;

String coverColor(int place) => _coverColors[place % _coverColors.length];

final String _instruction =
    '''You are a careful music curator. Recommend exactly $_asked REAL, widely-streamed studio songs for a private diary entry, ordered from BEST fit to weakest.
Rules:
0. First work out what the entry is ABOUT (work/OJT, school, family, friends, romance, health, money, self) and the exact feeling. Use love songs ONLY when the entry is about romance or someone the writer loves; never just because the mood is happy or sweet.
1. The entry's specific story and feelings come first. A song fits only if its actual lyrics and emotional arc match: relief or a kind boss/teacher -> songs about relief, gratitude, breathing easy; finishing a chapter or milestone -> songs about growth, pride, moving forward; burnout -> gentle grounding songs; celebration -> genuinely joyful songs; missing someone you love -> warm affectionate songs, NOT breakup songs.
2. Only name songs you are certain exist, with the exact official title and primary artist as listed on Apple Music/Deezer. If unsure a song exists, leave it out. No covers, karaoke, remixes or invented titles.
3. Taste hints are tie-breakers only. At most 2 songs per artist.
4. Follow the Music scope strictly.
5. whyItFits: under 100 characters, naming the feeling or moment in the entry that the song's lyrics match.
Return JSON: {"summary": string, "songs": [{"title", "artist", "language" (one of ${_languages.join(', ')}), "whyItFits"}]}''';

const Json _schema = <String, Object?>{
  'type': 'OBJECT',
  'properties': <String, Object?>{
    'summary': <String, Object?>{'type': 'STRING'},
    'songs': <String, Object?>{
      'type': 'ARRAY',
      'items': <String, Object?>{
        'type': 'OBJECT',
        'properties': <String, Object?>{
          'title': <String, Object?>{'type': 'STRING'},
          'artist': <String, Object?>{'type': 'STRING'},
          'language': <String, Object?>{'type': 'STRING', 'enum': _languages},
          'whyItFits': <String, Object?>{'type': 'STRING'},
        },
        'required': <String>['title', 'artist', 'language', 'whyItFits'],
      },
    },
  },
  'required': <String>['summary', 'songs'],
};

String _scopeRule(String scope) => switch (scope) {
      'All' ||
      'Mixed' =>
        'GLOBAL WIDE MIX: blend songs across MULTIPLE languages, including OPM, English/Western, Korean (K-Pop/K-R&B/K-Indie/K-Drama OST), and Chinese (Mandopop/C-Indie) or Japanese tracks that truly match the vibe.',
      'OPM' => '100% OPM (Filipino artists).',
      'Western' => '100% English / Western artists.',
      'Korean' => '100% Korean artists (K-Pop, K-R&B, K-Indie, K-Drama OST).',
      'Chinese' =>
        '100% Chinese / Mandopop / Taiwanese indie artists. Use common English/Pinyin + Chinese titles so iTunes/Deezer finds them easily.',
      _ => '100% Japanese artists (J-Pop, City Pop, Indie, Anime OST).',
    };

/// Songs for a diary entry. Groq and Gemini may read the entry; the backup
/// provider only gets its mood, themes and short summary (ADR-036).
class SongPicker {
  SongPicker(this._ai, this._catalog);

  final AiJsonService _ai;
  final MusicCatalog _catalog;

  /// So that opening the same entry again is instant. Kept per person, under a
  /// hash, because the request holds diary text.
  final Kept<Json> _recent =
      Kept<Json>(life: const Duration(minutes: 2), max: 100);

  Future<Json> pick(String userId, Json ask) async {
    final key = sha256Hex('$userId ${encodeJson(ask)}');
    final recent = _recent[key];
    if (recent != null) return recent.value;
    final answer = await _pick(ask);
    if (_catalog.isOn) _recent[key] = answer;
    return answer;
  }

  Future<Json> _pick(Json ask) async {
    final mood = ask.text('mood');
    final energy = ask.textOrNull('energy') ?? 'medium';
    final scope = ask.text('songLanguagePreference');
    final taste = ask['tasteProfile'] as Json? ?? const <String, Object?>{};
    final plays = ask['listeningTaste'] as Json? ?? const <String, Object?>{};
    final liked = ask.rows('likedSongs');
    final disliked = ask.rows('dislikedSongs');

    final blockedTitles = <String>{
      for (final title in <String>[
        ...disliked.map((s) => s.text('title')),
        ...ask.texts('excludeTitles'),
      ])
        if (normalizeTrackText(title) case final String tidy
            when tidy.isNotEmpty)
          tidy,
    };
    final sameMood = liked
        .where((s) => s.text('mood').toLowerCase() == mood.toLowerCase())
        .toList();
    final pool = buildListeningPool(
      await _catalog.pools(
        listeningPoolTags(
            mood: mood, energy: energy, languagePreference: scope),
        sameMood.isEmpty
            ? plays.rows('topTracks').take(2).toList()
            : sameMood
                .skip(sameMood.length < 2 ? 0 : sameMood.length - 2)
                .toList(),
      ),
      <String>{
        for (final s in disliked) songKey(s.text('title'), s.text('artist')),
      },
      blockedTitles,
    );

    final chosen = await _askAi(ask, taste, plays, pool, blockedTitles);
    final candidates = <Json>[...chosen.songs];
    final titles = <String>{
      ...blockedTitles,
      ...candidates.map((s) => normalizeTrackText(s.text('title'))),
    };
    for (final song in pickCuratedRealSongs(
      mood: mood,
      energy: energy,
      content: ask.text('content'),
      themes: ask.texts('themes'),
      languagePreference: scope,
      detectedLanguage: ask.textOrNull('language'),
      limit: 8,
      favoriteArtists: taste.texts('favoriteArtists'),
      favoriteGenres: taste.texts('favoriteGenres'),
      likedSongs: liked,
      dislikedSongs: disliked,
      excludeTitles: ask.texts('excludeTitles'),
    )) {
      if (titles.add(normalizeTrackText(song.text('title')))) {
        candidates.add(<String, Object?>{...song, 'origin': 'curated'});
      }
    }

    final checked = await Future.wait(<Future<Json?>>[
      for (final (place, song) in candidates.indexed)
        _verify(song, place, mood, energy),
    ]);
    final best = rankSongs(
      checked.nonNulls.toList(),
      buildTasteSignals(
        mood: mood,
        likedSongs: liked,
        dislikedSongs: disliked,
        skippedSongs: ask.rows('skippedSongs'),
        favoriteArtists: taste.texts('favoriteArtists'),
        topArtists: plays.texts('topArtists'),
        topTracks: plays.rows('topTracks'),
      ),
      limit: _shown,
    );
    return <String, Object?>{
      'songs': <Object?>[for (final song in best) song['song']],
      'summary': chosen.summary.isEmpty
          ? 'Real songs hand-picked for your ${mood.toLowerCase()} diary reflection.'
          : chosen.summary,
      'source': chosen.source,
      'personalized': liked.isNotEmpty ||
          const <String>['favoriteArtists', 'favoriteGenres', 'favoriteSongs']
              .any((key) => taste.texts(key).isNotEmpty),
    };
  }

  /// Groq, then Gemini, then the backup provider; no songs when all fail.
  Future<({List<Json> songs, String source, String summary})> _askAi(
    Json ask,
    Json taste,
    Json plays,
    List<Json> pool,
    Set<String> blockedTitles,
  ) async {
    final entry = ask.text('content').trim();
    final summary = ask.text('summary').trim();
    final hints = _hints(ask, taste, plays, pool);
    final about = taste.text('personalContext');
    final diaryPrompt = <String>[
      if (entry.isNotEmpty)
        'PRIMARY - Diary entry (match songs specifically to what happened and how the writer feels):\n"${takeChars(entry, 1400)}"',
      ...hints,
      if (about.isNotEmpty) 'Optional background context: $about',
    ].join('\n');
    final askers = <(String, Future<Json?> Function())>[
      (
        'groq',
        () => _ai.askProvider(
              _ai.config.groqLlm,
              system: _instruction,
              user: diaryPrompt,
              temperature: 0.4,
              maxTokens: 1400,
              timeout: const Duration(seconds: 9),
            ),
      ),
      if (_ai.config.geminiApiKey.isNotEmpty)
        (
          'gemini',
          () => _ai.tryGemini(
                prompt: diaryPrompt,
                instruction: _instruction,
                schema: _schema,
                temperature: 0.4,
                maxTokens: 2400,
                careful: true,
                within: const Duration(seconds: 13),
                // The main model knows songs far better, so it gets more time.
                hedgeAfter: const Duration(seconds: 8),
              ),
        ),
      (
        'fallback_ai',
        () => _ai.askProvider(
              _ai.config.fallbackLlm,
              system: _instruction,
              user: <String>[
                if (summary.isNotEmpty)
                  'Entry summary (no raw text shared): $summary',
                ...hints,
              ].join('\n'),
              temperature: 0.4,
              maxTokens: 1400,
              timeout: const Duration(seconds: 7),
            ),
      ),
    ];
    for (final (source, question) in askers) {
      Json? answer;
      try {
        answer = await question();
      } on AiFailed {
        continue;
      }
      final songs = _readSongs(answer?['songs'], ask, pool, blockedTitles);
      if (songs.isEmpty) continue;
      final said = answer?['summary'];
      return (
        songs: songs,
        source: source,
        summary: summary.isEmpty && said is String
            ? takeChars(said.trim(), 180)
            : summary,
      );
    }
    return (songs: const <Json>[], source: 'curated', summary: summary);
  }

  /// Everything the AI gets to know except the entry itself.
  static List<String> _hints(
      Json ask, Json taste, Json plays, List<Json> pool) {
    String names(Iterable<Json> songs, [String between = '; ']) =>
        songs.map((s) => '${s['title']} - ${s['artist']}').join(between);
    List<Json> last(List<Json> songs, int count) =>
        songs.skip(songs.length < count ? 0 : songs.length - count).toList();
    final language = ask.textOrNull('language');
    final liked = ask.rows('likedSongs');
    final disliked = ask.rows('dislikedSongs');
    final topArtists = plays.texts('topArtists');
    final topTracks = plays.rows('topTracks');
    return <String>[
      'Detected Mood: ${ask['mood']} | Energy: ${ask['energy'] ?? 'medium'}'
          '${language == null ? '' : ' | Entry language: $language'}',
      if (ask.texts('themes') case final List<String> themes
          when themes.isNotEmpty)
        'Detected Themes: ${themes.join(', ')}',
      'Music scope: ${_scopeRule(ask.text('songLanguagePreference'))}',
      if (topArtists.isNotEmpty || topTracks.isNotEmpty)
        'What this user actually plays on Spotify lately (taste hint, secondary to the entry): artists ${topArtists.take(10).join(', ')}; songs ${names(topTracks.take(8))}',
      if (pool.isNotEmpty)
        'Candidate pool from real listener data (prefer songs from this pool whenever they truly fit; you may add others you are certain exist):\n${names(pool, '\n')}',
      if (ask.texts('excludeTitles') case final List<String> titles
          when titles.isNotEmpty)
        'Exclude already shown: ${titles.join(', ')}',
      if (disliked.isNotEmpty)
        'NEVER suggest (disliked): ${names(last(disliked, 12))}',
      for (final (key, label, most) in const <(String, String, int)>[
        ('avoidVibes', 'Avoid vibes: ', 20),
        ('favoriteArtists', 'Secondary taste hint (tie-breaker only): ', 30),
        ('favoriteGenres', 'Secondary genre hint: ', 20),
        ('favoriteSongs', 'Secondary vibe reference: ', 10),
      ])
        if (taste.texts(key).isNotEmpty)
          '$label${taste.texts(key).take(most).join(key == 'favoriteSongs' ? '; ' : ', ')}',
      if (liked.isNotEmpty)
        'Songs this user loved before (with the mood they were in): ${last(liked, 8).map((s) => '${s['title']} - ${s['artist']}${s.filled('mood') == null ? '' : ' (${s['mood']})'}').join('; ')}',
    ];
  }

  static List<Json> _readSongs(
    Object? raw,
    Json ask,
    List<Json> pool,
    Set<String> blockedTitles,
  ) {
    final scope = ask.text('songLanguagePreference');
    final inPool = <String>{
      for (final s in pool) songKey(s.text('title'), s.text('artist')),
    };
    final seen = <String>{...blockedTitles};
    final out = <Json>[];
    for (final song in jsonRows(raw)) {
      if (song['title'] is! String || song['artist'] is! String) continue;
      final title = song.text('title').trim();
      final artist = song.text('artist').trim();
      final tidy = normalizeTrackText(title);
      if (artist.isEmpty || tidy.isEmpty || seen.contains(tidy)) continue;
      final said =
          _languages.contains(song['language']) ? song['language'] : 'Global';
      final language = said == 'English' ? 'Western' : said;
      if (scope != 'All' && scope != 'Mixed' && language != scope) continue;
      seen.add(tidy);
      final why =
          song['whyItFits'] is String ? song.text('whyItFits').trim() : '';
      out.add(<String, Object?>{
        'title': title,
        'artist': artist,
        'language': language,
        'whyItFits': why.isEmpty
            ? 'Matches your ${ask.text('mood').toLowerCase()} entry.'
            : takeChars(why, 150),
        'origin': 'ai',
        'aiRank': out.length,
        'fromListeningPool': inPool.contains(songKey(title, artist)),
      });
      if (out.length >= _asked) break;
    }
    return out;
  }

  /// Looks the song up and adds the answer's `song`. Null for an AI song that
  /// a catalog does not know, which is likely made up.
  Future<Json?> _verify(
      Json song, int place, String mood, String energy) async {
    final title = song.text('title');
    final artist = song.text('artist');
    final (:hit, :checked) = await _catalog.find(title, artist,
        language: song.textOrNull('language'));
    if (song['origin'] == 'ai' && hit == null && checked) return null;
    final slug = title.toLowerCase().replaceAll(RegExp('[^a-z0-9]+'), '-');
    final found = hit ??
        <String, Object?>{
          'id': 'curated-$place-$slug',
          'title': title,
          'artist': artist,
          'album': song.filled('album') ?? 'Single',
          'durationMs': song['durationMs'] ?? 215000,
          'previewUrl': null,
          'artworkUrl': null,
          'externalUrl': spotifySearchUrl(title, artist),
          'provider': 'curated',
        };
    return <String, Object?>{
      ...song,
      'title': found['title'],
      'artist': found['artist'],
      'hasPreview': found['previewUrl'] != null,
      'song': <String, Object?>{
        ...found,
        'energy': energy,
        'moods': <String>[mood],
        'language': song['language'],
        'whyItFits': song['whyItFits'],
        'coverColor': song['coverColor'] ?? coverColor(place),
      },
    };
  }
}
