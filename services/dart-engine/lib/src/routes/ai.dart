import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:shelf/shelf.dart';

import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../services/ai_json_service.dart';
import '../services/diary_reader.dart';
import '../services/expense_categorizer.dart';
import '../services/music_catalog.dart';
import '../services/song_picker.dart';

const Rule _key = Text(trim: true, min: 1, max: 64);

final Rule _expense = Fields(<String, Rule>{
  'description': const Text(trim: true, min: 1, max: 240),
  'merchant': const Text(trim: true, max: 120).nullish,
  'amountCentavos': const Number(min: 0).nullish,
  'useSubcategories': const Flag().orElse(true),
  'isRetry': const Flag().orElse(false),
  'examples': Items(
    Fields(<String, Rule>{
      'description': const Text(trim: true, min: 1, max: 120),
      'categoryKey': _key,
      'subcategoryKey': const Text(trim: true, max: 64).nullish,
    }),
    max: 12,
  ).orElse(const <Object?>[]),
  'categories': Items(
    Fields(<String, Rule>{
      'key': _key,
      'label': _key,
      'subcategories': const Items(
        Fields(<String, Rule>{
          'key': _key,
          'label': Text(trim: true, min: 1, max: 40),
        }),
        max: 40,
      ).orElse(const <Object?>[]),
    }),
    min: 1,
    max: 60,
  ),
});

final Rule _note = Fields(
  <String, Rule>{
    'content': const Text().optional,
    'text': const Text().optional,
    'personalContext': const Text(max: 500).optional,
  },
  check: (body) => _entryOf(body).isNotEmpty,
);
String _entryOf(Json body) =>
    takeChars((body.textOrNull('content') ?? body.text('text')).trim(), 4000);

Rule _texts(int max, int most) =>
    Items(Text(max: max), max: most).orElse(const <Object?>[]);
Rule _songs(int most, {bool mood = false}) => Items(
      Fields(<String, Rule>{
        'title': const Text(max: 120),
        'artist': const Text(max: 120),
        if (mood) 'mood': const Text(max: 40).optional,
      }),
      max: most,
    ).orElse(const <Object?>[]);

final Rule _songRequest = Fields(<String, Rule>{
  'content': const Text(max: 4000).orElse(''),
  'mood': const OneOf(diaryMoods).orElse('Calm'),
  'energy': const OneOf(energyLevels).optional,
  'themes': _texts(60, 6),
  'language': const OneOf(entryLanguages).optional,
  'summary': const Text(max: 300).optional,
  'songLanguagePreference': const OneOf(songScopes).orElse('All'),
  'tasteProfile': Fields(<String, Rule>{
    'favoriteArtists': _texts(80, 30),
    'favoriteGenres': _texts(80, 20),
    'favoriteSongs': _texts(100, 40),
    'avoidVibes': _texts(80, 20),
    'personalContext': const Text(max: 500).orElse(''),
  }).optional,
  'likedSongs': _songs(25, mood: true),
  'dislikedSongs': _songs(30),
  'skippedSongs': _songs(30),
  'listeningTaste': Fields(<String, Rule>{
    'topArtists': _texts(120, 30),
    'topTracks': _songs(30),
  }).optional,
  'excludeTitles': _texts(120, 24),
});

/// The checked body. These routes answer with the older error shape.
Json _read(Call c, Rule rule, String problem) {
  final issues = <Issue>[];
  final clean = rule.read(
      c.body['body'] ?? const <String, Object?>{}, const <String>[], issues);
  return issues.isEmpty
      ? clean! as Json
      : throw PlainError(400, 'bad_request', problem);
}

/// AI helpers and song lookups, under `/api/v1/ai` and, for older apps,
/// `/api`. [prefixes] share one memory of songs.
void addAiRoutes(List<ApiRoutes> prefixes) {
  final services = prefixes.first.services;
  final ai = AiJsonService(config: services.config, client: services.client);
  final catalog = MusicCatalog(services.config, services.client);
  final categorizer = ExpenseCategorizer(ai);
  final reader = DiaryReader(ai);
  final picker = SongPicker(ai, catalog);

  Future<Response> answer(
    Future<Json?> Function() ask, {
    required String notConfigured,
  }) async {
    try {
      final result = await ask();
      if (result != null) return jsonResponse(result);
      throw const PlainError(
          502, 'bad_response', 'Invalid JSON returned from AI model.');
    } on AiNotConfigured {
      throw PlainError(503, 'missing_api_key', notConfigured);
    } on AiFailed catch (error) {
      throw PlainError(error.status, error.code, error.message);
    }
  }

  for (final routes in prefixes) {
    routes
      ..post(
        '/categorize-expense',
        (c) => answer(
          () => categorizer.categorize(
            _read(c, _expense, 'Description and categories are required.'),
          ),
          notConfigured: 'No AI provider is configured on the server.',
        ),
        body: const Whole(),
        ai: true,
      )
      ..post(
        '/analyze-note',
        (c) {
          final note = _read(c, _note, 'Diary note content is required.');
          return answer(
            () => reader.read(
                _entryOf(note), note.text('personalContext').trim()),
            notConfigured: 'No AI service is available right now.',
          );
        },
        body: const Whole(),
        ai: true,
      )
      ..post(
        '/recommend-songs',
        (c) async => jsonResponse(
          await picker.pick(
            c.userId,
            _read(c, _songRequest, 'Invalid song recommendation request.'),
          ),
        ),
        body: const Whole(),
        ai: true,
      )
      ..get(
        '/trending-songs',
        (c) async => jsonResponse(<String, Object?>{
          'songs': <Json>[
            for (final (place, song) in (await catalog.trending()).indexed)
              <String, Object?>{
                'id': 'itunes-${song['appleId']}',
                'title': song['title'],
                'artist': song['artist'],
                'album': song.filled('album') ?? 'Single',
                'durationMs': song['durationMs'] ?? 210000,
                'energy': 'medium',
                'moods': const <String>[],
                'language': song['language'],
                'whyItFits': '#${song['rank']} in the Philippines this week',
                'coverColor': coverColor(place),
                'previewUrl': song['previewUrl'],
                'artworkUrl': song['artworkUrl'],
                'externalUrl': song.filled('url') ??
                    spotifySearchUrl(song.text('title'), song.text('artist')),
                'provider': 'itunes',
              },
          ],
          'updatedAt': c.now.millisecondsSinceEpoch,
        }),
        limiter: services.aiLimiter,
      )
      ..get(
        '/search-songs',
        (c) async => jsonResponse(<String, Object?>{
          'songs': await _search(catalog, _asked(c, 'q', 120)),
        }),
        limiter: services.aiLimiter,
      )
      ..get(
        '/song-lyrics',
        (c) async {
          final (title, artist) = _song(c);
          return jsonResponse(
              await catalog.lyrics(title, artist, _asked(c, 'album', 140)));
        },
        limiter: services.aiLimiter,
      )
      ..get(
        '/song-preview',
        (c) async {
          final (title, artist) = _song(c);
          final hit = (await catalog.find(title, artist, patient: true)).hit;
          return jsonResponse(<String, Object?>{
            for (final key in const <String>[
              'previewUrl',
              'artworkUrl',
              'externalUrl',
              'durationMs',
              'provider',
            ])
              key: hit?[key],
          });
        },
        limiter: services.aiLimiter,
      );
  }
}

String _asked(Call c, String name, int max) =>
    takeChars((c.query(name) ?? '').trim(), max);

(String, String) _song(Call c) {
  final title = _asked(c, 'title', 140);
  final artist = _asked(c, 'artist', 140);
  return title.isEmpty || artist.isEmpty
      ? throw const PlainError(
          400, 'bad_request', 'Song title and artist are required.')
      : (title, artist);
}

Future<List<Json>> _search(MusicCatalog catalog, String query) async {
  if (query.isEmpty) return curatedSongs.take(8).toList();
  final hits = await catalog.search(query);
  final words = query.toLowerCase();
  return hits.isEmpty
      ? curatedSongs
          .where((song) => const <String>['title', 'artist', 'album']
              .any((key) => song.text(key).toLowerCase().contains(words)))
          .toList()
      : <Json>[
          for (final (place, hit) in hits.indexed)
            <String, Object?>{
              ...hit,
              'energy': 'medium',
              'moods': const <String>['Calm'],
              'language': 'Global',
              'whyItFits':
                  'Live catalog match — tap play to preview or + to attach.',
              'coverColor': coverColor(place),
            },
        ];
}
