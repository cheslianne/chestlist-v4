import 'package:chestlist_dart/chestlist_dart.dart';

import '../http/json.dart';
import 'ai_json_service.dart';

const String _sleepPrompt =
    'Extract sleep metrics from this Huawei Health sleep screenshot. Return JSON only. If this image is not a sleep summary or sleep hours cannot be read, set readable to false.';
const String _sleepInstruction =
    'You read a Huawei Health mobile sleep screen screenshot for a personal wellness planner. Extract total sleep in minutes, bedtime (HH:MM 24h or null), wakeTime (HH:MM 24h or null), sleepScore (0-100 or null), sleep stage minutes if visible (deepMin, lightMin, remMin, awakeMin), confidence (0..1), and a short 1-sentence friendly summary. Never provide medical advice.';
const String _sleepKeys =
    'Keys: "readable" (boolean), "sleepMinutes" (integer), "bedtime" (HH:MM or null), "wakeTime" (HH:MM or null), "sleepScore" (integer or null), "deepMin", "lightMin", "remMin", "awakeMin" (integers or null), "confidence" (0..1), "summary" (string).';
const String _dayPlanInstruction =
    'You are a warm, calm, non-medical daily pacing coach for a student/young adult. Write a concise, reassuring 1-2 sentence day summary and a 1-sentence gentle habit suggestion matched to their sleep and energy budget. Never give medical advice, never shame missed tasks. Return JSON only.';
const String _patternsInstruction =
    'You summarize personal sleep, energy, and mood pacing patterns warmly in plain English. Never provide medical advice or diagnoses. Return JSON with summary (1-2 sentences), observations (2-3 short bullets), and gentleSuggestions (2 practical planning ideas).';

const Json _string = <String, Object?>{'type': 'STRING'};
const Json _maybeString = <String, Object?>{'type': 'STRING', 'nullable': true};
const Json _whole = <String, Object?>{'type': 'INTEGER'};
const Json _maybeWhole = <String, Object?>{'type': 'INTEGER', 'nullable': true};
const Json _strings = <String, Object?>{'type': 'ARRAY', 'items': _string};
const List<String> _stages = <String>[
  'deepMin',
  'lightMin',
  'remMin',
  'awakeMin'
];
final RegExp _clock = RegExp(r'^([01]\d|2[0-3]):[0-5]\d$');

/// Writes the friendly words of Energy & Cycle. The numbers always come from
/// the calculators; without an AI the calculators' own words stay.
class EnergyCoach {
  const EnergyCoach(this._ai);

  final AiJsonService _ai;

  /// Reads a Huawei sleep screenshot; null when it does not show sleep hours.
  /// When Groq says it is not a sleep screen, that is final.
  Future<Json?> readSleep(AiImage image) => _ai.readPhoto<Json>(
        image: image,
        prompt: _sleepPrompt,
        instruction: _sleepInstruction,
        jsonKeys: _sleepKeys,
        geminiSchema: <String, Object?>{
          'type': 'OBJECT',
          'properties': <String, Object?>{
            'readable': const <String, Object?>{'type': 'BOOLEAN'},
            'sleepMinutes': _whole,
            'bedtime': _maybeString,
            'wakeTime': _maybeString,
            'sleepScore': _maybeWhole,
            for (final stage in _stages) stage: _maybeWhole,
            'confidence': const <String, Object?>{'type': 'NUMBER'},
            'summary': _string,
          },
          'required': const <String>[
            'readable',
            'sleepMinutes',
            'confidence',
            'summary'
          ],
        },
        maxTokens: 500,
        clean: normalizeSleep,
        secondLook: false,
        groqTimeout: const Duration(seconds: 15),
        geminiTimeout: const Duration(seconds: 12),
      );

  /// Puts the day plan into warmer words.
  Future<Json> wordDayPlan(Json plan, List<Json> openTasks) async {
    final titles = <Object?, String>{
      for (final task in openTasks) task['id']: task.text('title'),
    };
    final written = await _write(
      instruction: _dayPlanInstruction,
      keys: 'Keys: "summary" (string), "gentleHabitFocus" (string).',
      prompt: 'Personal pacing context:\n${encodeJson(<String, Object?>{
            'date': plan['date'],
            'energyContext': plan['energyContext'],
            'recommendedCapacityMinutes': plan['recommendedCapacityMinutes'],
            'suggestedTopTasks': <String>[
              for (final id in plan.texts('suggestedTop3TaskIds'))
                titles[id] ?? '',
            ],
            'deferredCount':
                (plan['suggestedDeferrals'] as List<Object?>?)?.length ?? 0,
          })}',
      properties: const <String, Object?>{
        'summary': _string,
        'gentleHabitFocus': _string,
      },
      maxTokens: 400,
      timeout: const Duration(seconds: 8),
    );
    if (written == null) return plan;
    final focus = written.answer['gentleHabitFocus'];
    return <String, Object?>{
      ...plan,
      'summary': _summaryOf(written.answer),
      if (focus is String && focus.trim().isNotEmpty)
        'gentleHabitFocus': takeChars(focus.trim(), 220),
      'source': written.source,
    };
  }

  /// Puts the pattern report into words. Only totals are sent.
  Future<Json> wordPatterns(Json report, Json totals) async {
    final written = await _write(
      instruction: _patternsInstruction,
      keys:
          'Keys: "summary" (string), "observations" (array of strings), "gentleSuggestions" (array of strings).',
      prompt: 'Aggregated wellness rhythm summary:\n${encodeJson(totals)}',
      properties: const <String, Object?>{
        'summary': _string,
        'observations': _strings,
        'gentleSuggestions': _strings,
      },
      maxTokens: 600,
      timeout: const Duration(seconds: 9),
    );
    if (written == null) return report;
    List<String>? lines(String key, int max) {
      final value = written.answer[key];
      return value is List
          ? value
              .whereType<String>()
              .where((line) => line.trim().isNotEmpty)
              .take(max)
              .toList()
          : null;
    }

    return <String, Object?>{
      ...report,
      'summary': _summaryOf(written.answer),
      'observations': lines('observations', 4) ?? report['observations'],
      'gentleSuggestions':
          lines('gentleSuggestions', 3) ?? report['gentleSuggestions'],
      'source': written.source,
    };
  }

  /// Groq first, Gemini as the backup (ADR-036). Null when neither wrote a
  /// summary.
  Future<({Json answer, String source})?> _write({
    required String instruction,
    required String keys,
    required String prompt,
    required Json properties,
    required int maxTokens,
    required Duration timeout,
  }) async {
    final groq = await _ai.askProvider(
      _ai.config.groqLlm,
      system: '$instruction\n$keys',
      user: prompt,
      temperature: 0.5,
      maxTokens: maxTokens,
      timeout: timeout,
    );
    if (groq != null && _hasSummary(groq)) {
      return (answer: groq, source: 'groq');
    }
    if (_ai.config.geminiApiKey.isEmpty) return null;
    try {
      final gemini = await _ai.askGemini(
        prompt: prompt,
        instruction: instruction,
        schema: <String, Object?>{
          'type': 'OBJECT',
          'properties': properties,
          'required': properties.keys.toList(),
        },
        timeout: timeout,
        accept: _hasSummary,
      );
      return (answer: gemini, source: 'gemini');
    } on AiFailed {
      return null;
    }
  }
}

bool _hasSummary(Json answer) {
  final summary = answer['summary'];
  return summary is String && summary.trim().isNotEmpty;
}

String _summaryOf(Json answer) => takeChars(answer.text('summary').trim(), 260);

/// Cleans one reading of a sleep screenshot; null when it shows no sleep.
Json? normalizeSleep(Json raw) {
  final read = raw.numOrNull('sleepMinutes');
  if (!raw.flag('readable') || read == null || read <= 0) return null;
  final minutes = jsRound(read).clamp(15, 1440);
  String? clock(String key) {
    final value = raw.text(key).trim();
    return _clock.hasMatch(value) ? value : null;
  }

  final score = raw.numOrNull('sleepScore');
  final stages = <String, Object?>{
    for (final stage in _stages)
      if (raw.numOrNull(stage) case final num value when value >= 0)
        stage: jsRound(value),
  };
  return <String, Object?>{
    'sleepMinutes': minutes,
    'bedtime': clock('bedtime'),
    'wakeTime': clock('wakeTime'),
    'sleepScore': score == null ? null : jsRound(score).clamp(0, 100),
    'sleepStages': stages.isEmpty ? null : stages,
    'confidence': (raw.numOrNull('confidence') ?? 0.85).clamp(0, 1),
    'summary': _hasSummary(raw)
        ? takeChars(raw.text('summary').trim(), 180)
        : 'Detected ${formatSleepDuration(minutes)} of sleep from your Huawei Health screenshot.',
  };
}
