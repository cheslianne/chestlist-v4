import 'package:chestlist_dart/chestlist_dart.dart';

import 'ai_json_service.dart';

const List<String> diaryMoods = <String>[
  'Happy',
  'Calm',
  'Excited',
  'Grateful',
  'Inspired',
  'Tired',
  'Anxious',
  'Sad',
  'Frustrated',
  'Yearning',
];
const List<String> energyLevels = <String>['low', 'medium', 'high'];
const List<String> entryLanguages = <String>['English', 'Tagalog', 'Taglish'];

const String _instruction =
    'Read a short diary entry (English, Tagalog, or Taglish). Return JSON with mood (enum), language, energy (low/medium/high), 1-3 short themes (distinguish warm mutual kilig/affection from heartbreak), and one warm concise reflection sentence.';

/// Reads the mood of a diary entry. The entry goes to Groq, whose account
/// keeps no data, or to Gemini; never to the backup provider (ADR-036).
class DiaryReader {
  const DiaryReader(this._ai);

  final AiJsonService _ai;

  /// Null when the AI's answer could not be read. Throws [AiFailed] or
  /// [AiNotConfigured].
  Future<Json?> read(String entry, String aboutThem) async {
    final prompt = <String>[
      if (aboutThem.isNotEmpty) 'User context:\n$aboutThem\n',
      'Entry:\n"$entry"',
    ].join('\n');
    final groq = await _ai.askProvider(
      _ai.config.groqLlm,
      system: '$_instruction\n'
          'Keys: "mood" (one of ${diaryMoods.join(', ')}), "language" (English, Tagalog or Taglish), "summary" (the reflection sentence), "energy" (low, medium or high), "themes" (array of 1-3 short strings).',
      user: prompt,
      maxTokens: 300,
      timeout: const Duration(seconds: 6),
    );
    if (groq?['mood'] is String) return _clean(groq!);
    if (_ai.config.geminiApiKey.isEmpty) throw const AiNotConfigured();
    final gemini = await _ai.tryGemini(
      prompt: prompt,
      instruction: _instruction,
      schema: _schema,
      temperature: 0.3,
      maxTokens: 220,
      within: const Duration(milliseconds: 7500),
      hedgeAfter: const Duration(milliseconds: 1800),
    );
    return gemini == null ? null : _clean(gemini);
  }

  static const Json _schema = <String, Object?>{
    'type': 'OBJECT',
    'properties': <String, Object?>{
      'mood': <String, Object?>{'type': 'STRING', 'enum': diaryMoods},
      'language': <String, Object?>{'type': 'STRING', 'enum': entryLanguages},
      'summary': <String, Object?>{'type': 'STRING'},
      'energy': <String, Object?>{'type': 'STRING', 'enum': energyLevels},
      'themes': <String, Object?>{
        'type': 'ARRAY',
        'items': <String, Object?>{'type': 'STRING'},
      },
    },
    'required': <String>['mood', 'language', 'summary', 'energy', 'themes'],
  };

  static Json _clean(Json answer) {
    String oneOf(List<String> options, String key, String otherwise) =>
        options.contains(answer[key]) ? answer.text(key) : otherwise;
    final themes = answer['themes'];
    return <String, Object?>{
      'mood': oneOf(diaryMoods, 'mood', 'Calm'),
      'language': oneOf(entryLanguages, 'language', 'English'),
      'summary': answer['summary'] is String
          ? takeChars(answer.text('summary').trim(), 180)
          : '',
      'energy': oneOf(energyLevels, 'energy', 'medium'),
      'themes': themes is List
          ? themes.whereType<String>().take(3).toList()
          : const <String>[],
    };
  }
}
