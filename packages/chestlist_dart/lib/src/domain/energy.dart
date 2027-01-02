library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Sleep bands, energy battery (ADR-085), focus capacity and the offline day
/// plan (R-45, ADR-018).

const List<String> canonicalMoods = <String>[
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
const List<String> weatherOptions = <String>[
  'Sunny',
  'Partly Cloudy',
  'Cloudy',
  'Rainy',
  'Stormy',
  'Breezy',
];

typedef EnergyPreset = ({
  String label,
  String shortLabel,
  int chargePercent,
  int baseCapacityMinutes,
});

const Map<String, EnergyPreset> energyPresets = <String, EnergyPreset>{
  'rest': (
    label: 'Rest Mode',
    shortLabel: 'Rest',
    chargePercent: 10,
    baseCapacityMinutes: 30,
  ),
  '30': (
    label: 'Gentle 30%',
    shortLabel: '30%',
    chargePercent: 30,
    baseCapacityMinutes: 90,
  ),
  '50': (
    label: 'Steady 50%',
    shortLabel: '50%',
    chargePercent: 50,
    baseCapacityMinutes: 180,
  ),
  '100': (
    label: 'Full 100%',
    shortLabel: '100%',
    chargePercent: 100,
    baseCapacityMinutes: 300,
  ),
};

EnergyPreset _presetOf(String? level) =>
    energyPresets[level ?? '50'] ?? energyPresets['50']!;

/// How full each battery cell is, 0 to 1, so 50% fills half the battery.
List<double> batteryCellFill(String? level, {int cells = 4}) {
  final charge = energyPresets[level]?.chargePercent ?? 0;
  final perCell = 100 / cells;
  return <double>[
    for (var i = 0; i < cells; i++)
      ((charge - i * perCell) / perCell).clamp(0, 1).toDouble(),
  ];
}

int? _clockMinutes(String time) {
  final match = RegExp(r'^([01]?\d|2[0-3]):([0-5]\d)$').firstMatch(time.trim());
  return match == null
      ? null
      : int.parse(match[1]!) * 60 + int.parse(match[2]!);
}

/// Minutes asleep between two `HH:MM` times, crossing midnight when needed.
/// Null when invalid, under 15 minutes or over 18 hours.
int? sleepMinutesBetween(String bedtime, String wakeTime) {
  final bed = _clockMinutes(bedtime);
  final wake = _clockMinutes(wakeTime);
  if (bed == null || wake == null) return null;
  final minutes = (wake - bed) % 1440;
  return minutes >= 15 && minutes <= 18 * 60 ? minutes : null;
}

String formatSleepDuration(num? sleepMinutes) {
  if (sleepMinutes == null || !sleepMinutes.isFinite || sleepMinutes <= 0) {
    return 'Not logged';
  }
  final safe = jsRound(sleepMinutes);
  final rest = safe % 60;
  return rest == 0 ? '${safe ~/ 60}h' : '${safe ~/ 60}h ${rest}m';
}

Json classifySleepQuality(num? sleepMinutes) {
  Json guide(
          String band, String label, String hint, String tone, String hours) =>
      <String, Object?>{
        'band': band,
        'label': label,
        'shortHint': hint,
        'tone': tone,
        'hoursFormatted': hours,
      };
  if (sleepMinutes == null || !sleepMinutes.isFinite || sleepMinutes <= 0) {
    return guide(
        'unlogged',
        'No sleep logged yet',
        'Add your sleep hours or import a Huawei Health screenshot.',
        'muted',
        '—');
  }
  final minutes = jsRound(sleepMinutes);
  final hours = formatSleepDuration(minutes);
  if (minutes < 330) {
    return guide(
        'short',
        'Short Sleep (< 5.5h)',
        'Keep today extra gentle — lower your focus load and rest early.',
        'alert',
        hours);
  }
  if (minutes < 420) {
    return guide(
        'light',
        'Light Sleep (5.5–6.9h)',
        'A bit short of your sweet spot — pace your blocks with breaks.',
        'warning',
        hours);
  }
  if (minutes <= 540) {
    return guide(
        'sweet_spot',
        'Sweet Spot (7–9h)',
        'Well rested — steady clarity for your Top 3 priorities.',
        'secondary',
        hours);
  }
  return guide(
      'long',
      'Deep Recovery (> 9h)',
      'Your body took extra recovery time — ease smoothly into the day.',
      'primary',
      hours);
}

/// Focus minutes for the day from energy, sleep and an optional cycle phase,
/// in 15-minute steps.
int computeDailyFocusCapacityMinutes({
  String? energyLevel,
  num? sleepMinutes,
  String? cyclePhase,
}) {
  final resting = energyLevel == 'rest';
  var capacity = _presetOf(energyLevel).baseCapacityMinutes;
  void scale(double factor) => capacity = jsRound(capacity * factor);

  if (sleepMinutes != null && sleepMinutes.isFinite && sleepMinutes > 0) {
    if (sleepMinutes < 330) {
      scale(0.65);
    } else if (sleepMinutes < 420) {
      scale(0.85);
    } else if (sleepMinutes >= 450 && sleepMinutes <= 540 && !resting) {
      scale(1.05);
    }
  }
  if (cyclePhase == 'Menstrual') {
    scale(0.8);
  } else if (cyclePhase == 'Luteal') {
    scale(0.92);
  } else if (cyclePhase == 'Ovulatory' && !resting) {
    scale(1.05);
  }
  return jsRound(capacity.clamp(20, 360) / 15) * 15;
}

/// The day plan that works without any AI.
Json buildDeterministicDayPlan({
  required String date,
  String? energyLevel,
  num? sleepMinutes,
  String? cyclePhase,
  int? cycleDay,
  bool discreteMode = false,
  required Iterable<Json> tasks,
}) {
  final capacity = computeDailyFocusCapacityMinutes(
    energyLevel: energyLevel,
    sleepMinutes: sleepMinutes,
    cyclePhase: cyclePhase,
  );
  final level = energyLevel ?? '50';
  final gentle = level == 'rest' || level == '30';
  final sleepPart = sleepMinutes != null && sleepMinutes > 0
      ? '${formatSleepDuration(sleepMinutes)} sleep'
      : 'Sleep not logged';
  final dayPart = cycleDay == null || cycleDay == 0 ? '' : ' Day $cycleDay';
  final cyclePart =
      cyclePhase != null && !discreteMode ? ' · $cyclePhase$dayPart' : '';

  const weight = <String, int>{
    'very_high': 4,
    'high': 3,
    'medium': 2,
    'low': 1
  };
  final ranked = stableSorted(tasks, (a, b) {
    final star = a.flag('isTopThree');
    if (star != b.flag('isTopThree')) return star ? -1 : 1;
    final byPriority =
        (weight[b['priority']] ?? 0) - (weight[a['priority']] ?? 0);
    if (byPriority != 0) return byPriority;
    final dueA = a.filled('dueDate');
    final dueB = b.filled('dueDate');
    if (dueA != null && dueB != null) return dueA.compareTo(dueB);
    if (dueA != null) return -1;
    return dueB != null ? 1 : 0;
  });

  int estimate(Json task, int fallback) {
    final minutes = task.whole('estimatedMinutes');
    return minutes == 0 ? fallback : minutes;
  }

  final maxTop = level == 'rest'
      ? 1
      : level == '30'
          ? 2
          : 3;
  final top = <Json>[];
  final deferred = <Json>[];
  var used = 0;
  for (final task in ranked) {
    final minutes = estimate(task, 30).clamp(15, 120);
    if (top.length < maxTop && used + minutes <= capacity + 15) {
      top.add(task);
      used += minutes;
    } else if (ranked.length > maxTop) {
      deferred.add(task);
    }
  }

  var cursor = gentle ? 600 : 570;
  final blocks = <Json>[];
  for (final task in top) {
    final minutes = estimate(task, level == 'rest' ? 25 : 45).clamp(20, 90);
    blocks.add(<String, Object?>{
      'taskId': task['id'],
      'title': task['title'],
      'startMinute': cursor,
      'endMinute': math.min(1380, cursor + minutes),
      'priority': task['priority'],
    });
    cursor += minutes + 20;
  }

  final deferTo = addCalendarDays(date, cyclePhase == 'Menstrual' ? 2 : 1);
  final window = formatSleepDuration(capacity);
  return <String, Object?>{
    'date': date,
    'recommendedCapacityMinutes': capacity,
    'energyContext': '${_presetOf(level).label} · $sleepPart$cyclePart',
    'summary': switch (level) {
      'rest' =>
        'Today is a rest-first day. Pick just one tiny must-do, hydrate well, and let the rest wait.',
      '30' => 'Aim for about $window of gentle focus across '
          '${top.isEmpty ? 1 : top.length} key win${top.length == 1 ? '' : 's'}, with plenty of breathing room.',
      '50' => 'You have a steady $window focus window today — clear your Top '
          '${top.isEmpty ? 3 : top.length} and save extra errands for later.',
      _ =>
        'You’re well-charged with $window of deep focus capacity — tackle your highest-priority block first while momentum is fresh.',
    },
    'gentleHabitFocus': gentle
        ? 'Just water, gentle stretching, and an early wind-down count as a full win today.'
        : 'Stack one easy 5-minute habit right after your morning focus block to keep your streak warm.',
    'suggestedTop3TaskIds': <Object?>[for (final task in top) task['id']],
    'suggestedDeferrals': <Json>[
      for (final task in deferred.take(3))
        <String, Object?>{
          'taskId': task['id'],
          'title': task['title'],
          'suggestedDate': deferTo,
          'reason': gentle
              ? 'Protects today’s lighter energy budget'
              : 'Keeps today focused on your Top 3 without overwhelm',
        },
    ],
    'suggestedBlocks': blocks,
    'source': 'deterministic',
    'disclaimer': 'Personal planning helper only — not medical advice.',
  };
}

String? _mostCommon(Map<String, int> counts) {
  String? top;
  var best = 0;
  counts.forEach((name, count) {
    if (count > best) {
      top = name;
      best = count;
    }
  });
  return top;
}

/// Patterns over daily logs. Night check-in moods replace the picker mood of
/// the same day (ADR-034).
Json computePersonalPatternStats(
  List<Json> logs, [
  Map<String, List<String>> checkinMoodsByDate = const <String, List<String>>{},
]) {
  final sleep = logs
      .map((l) => l.numOrNull('sleepMinutes'))
      .nonNulls
      .where((m) => m > 0)
      .toList();
  final average = sleep.isEmpty
      ? null
      : jsRound(sleep.fold<num>(0, (sum, m) => sum + m) / sleep.length);
  final sweetSpot = sleep.where((m) => m >= 420 && m <= 540).length;
  final moods = <String, int>{};
  final weather = <String, int>{};
  void count(Map<String, int> counts, String name) =>
      counts.update(name, (n) => n + 1, ifAbsent: () => 1);

  final dates = logs.map((l) => l.text('logDate')).toSet();
  checkinMoodsByDate.forEach((date, list) {
    for (final mood in list) {
      count(moods, mood);
    }
    if (list.isNotEmpty) dates.add(date);
  });
  var highDays = 0;
  var restDays = 0;
  for (final log in logs) {
    final mood = log.filled('mood');
    if (mood != null &&
        (checkinMoodsByDate[log['logDate']] ?? const <String>[]).isEmpty) {
      count(moods, mood);
    }
    final sky = log.filled('weather');
    if (sky != null) count(weather, sky);
    final level = log['energyLevel'];
    if (level == '100') highDays++;
    if (level == 'rest' || level == '30') restDays++;
  }
  final topMood = _mostCommon(moods);
  String s(int n) => n == 1 ? '' : 's';
  final highlights = <String>[
    if (average != null)
      'Average sleep over ${sleep.length} logged day${s(sleep.length)} is '
          '${formatSleepDuration(average)} ($sweetSpot in the 7–9h sweet spot).',
    if (topMood != null)
      'Your most frequent check-in mood was $topMood '
          '(${moods[topMood]} day${s(moods[topMood]!)}).',
    if (highDays > 0 || restDays > 0)
      'You logged $highDays full-energy day${s(highDays)} and '
          '$restDays gentler rest/30% day${s(restDays)}.',
  ];
  return <String, Object?>{
    'daysTracked': dates.length,
    'avgSleepMinutes': average,
    'sweetSpotSleepDays': sweetSpot,
    'moodCounts': moods,
    'weatherCounts': weather,
    'topMood': topMood,
    'topWeather': _mostCommon(weather),
    'highEnergyDaysCount': highDays,
    'restDaysCount': restDays,
    'highlights': highlights.isEmpty
        ? <String>[
            'Log a few days of sleep, energy, and mood to unlock personal pacing insights.',
          ]
        : highlights,
  };
}
