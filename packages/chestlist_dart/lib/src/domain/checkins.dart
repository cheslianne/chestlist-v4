library;

import 'js_compat.dart';

/// Morning and night check-ins (ADR-030, ADR-034).

/// The moods in picker order.
const Map<String, String> emotionLabels = <String, String>{
  'excited': 'Excited',
  'happy': 'Happy',
  'productive': 'Productive',
  'normal': 'Normal',
  'sad': 'Yearning / sad',
  'stressed': 'Stressed',
  'nervous': 'Nervous',
  'annoyed': 'Annoyed',
  'bored': 'Bored',
  'tired': 'Tired',
  'unwell': 'Unwell',
};
const int maxEmotionsPerDay = 3;
const int maxPriorities = 3;
const int maxPriorityLength = 120;
const int maxPositiveLength = 280;
const int maxSongFieldLength = 120;
const int maxBookTitleLength = 160;
const int eveningStartHour = 17;

Json emptyCheckin(String logDate) => <String, Object?>{
      'logDate': logDate,
      'sleepQuality': null,
      'energy': null,
      'priorities': <Json>[],
      'emotions': <String>[],
      'criedCount': null,
      'positive': '',
      'song': null,
      'waterGlasses': null,
      'screenTimeMinutes': null,
      'habits': <String, Object?>{
        'studied': null,
        'prayed': null,
        'read': null
      },
      'bookTitle': '',
      'moments': <String, Object?>{
        'friends': null,
        'newPlace': null,
        'fastFood': null,
      },
      'morningDoneAt': null,
      'nightDoneAt': null,
      'updatedAt': null,
    };

/// Known moods, each once, at most three; the first picked stays the main one.
List<String> normalizeEmotions(Iterable<Object?> input) => input
    .whereType<String>()
    .where(emotionLabels.containsKey)
    .toSet()
    .take(maxEmotionsPerDay)
    .toList();

List<Json> normalizePriorities(Iterable<Json> input) => input
    .map((p) => <String, Object?>{
          'text': takeChars(p.text('text').trim(), maxPriorityLength),
          'done': p.flag('done'),
        })
    .where((p) => p.text('text').isNotEmpty)
    .take(maxPriorities)
    .toList();

bool isEveningHour(int manilaHour) => manilaHour >= eveningStartHour;

/// `morning`, `night` or `done`: which check-in to show first.
String suggestedCheckinPart(Json checkin, int manilaHour) {
  final morningDone = checkin.filled('morningDoneAt') != null;
  final nightDone = checkin.filled('nightDoneAt') != null;
  if (nightDone) return morningDone || manilaHour >= 12 ? 'done' : 'morning';
  if (!morningDone && !isEveningHour(manilaHour)) return 'morning';
  return 'night';
}

/// One day of the year grid. Private text (positive, song, book) is left out.
Json toGridDay(
  Json checkin, {
  num? sleepMinutes,
  num? steps,
  List<String> habitsDone = const <String>[],
  Json? focus,
}) {
  final priorities = checkin.rows('priorities');
  return <String, Object?>{
    for (final key in const <String>[
      'logDate',
      'sleepQuality',
      'energy',
      'emotions',
      'criedCount',
      'waterGlasses',
      'screenTimeMinutes',
      'habits',
      'moments',
    ])
      key: checkin[key],
    'prioritiesTotal': priorities.length,
    'prioritiesDone': priorities.where((p) => p.flag('done')).length,
    'sleepMinutes': sleepMinutes,
    'steps': steps,
    'habitsDone': habitsDone,
    'focus': focus ?? <String, Object?>{'studies': 0, 'work': 0, 'learning': 0},
  };
}

/// Glasses over a set of days. Days with no entry are skipped.
Json waterTotals(Iterable<Json> days) {
  final glasses =
      days.map((d) => d.numOrNull('waterGlasses')).nonNulls.toList();
  final total = glasses.fold<num>(0, (sum, n) => sum + n);
  return <String, Object?>{
    'total': total,
    'daysLogged': glasses.length,
    'average': glasses.isEmpty ? 0 : total / glasses.length,
  };
}

/// Mood labels per date, for Mood & Patterns.
Map<String, List<String>> checkinMoodLabelsByDate(Iterable<Json> checkins) {
  final byDate = <String, List<String>>{};
  for (final checkin in checkins) {
    final labels = normalizeEmotions(checkin.texts('emotions'))
        .map((key) => emotionLabels[key]!)
        .toList();
    if (labels.isNotEmpty) byDate[checkin.text('logDate')] = labels;
  }
  return byDate;
}

/// Applies a save. A key that is absent from [patch] keeps its saved value.
Json applyCheckinPatch(Json current, Json patch, String now) {
  Json group(String key) => <String, Object?>{
        ...?(current[key] as Map<String, Object?>?),
        ...?(patch[key] as Map<String, Object?>?),
      };
  return <String, Object?>{
    ...current,
    for (final key in const <String>[
      'sleepQuality',
      'energy',
      'criedCount',
      'song',
      'waterGlasses',
      'screenTimeMinutes',
    ])
      if (patch.containsKey(key)) key: patch[key],
    if (patch['priorities'] != null)
      'priorities': normalizePriorities(patch.rows('priorities')),
    if (patch['emotions'] != null)
      'emotions': normalizeEmotions(patch.texts('emotions')),
    if (patch['positive'] != null) 'positive': patch.text('positive').trim(),
    if (patch['bookTitle'] != null) 'bookTitle': patch.text('bookTitle').trim(),
    'habits': group('habits'),
    'moments': group('moments'),
    'morningDoneAt':
        current['morningDoneAt'] ?? (patch['part'] == 'morning' ? now : null),
    'nightDoneAt':
        current['nightDoneAt'] ?? (patch['part'] == 'night' ? now : null),
    'updatedAt': now,
  };
}
