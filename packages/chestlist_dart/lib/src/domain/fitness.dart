library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Walking streak. A day counts when steps reach the Chestlist goal or any
/// workout was recorded. Today never breaks the streak while it is running.

const int defaultDailyStepGoal = 5000;
const int minDailyStepGoal = 1000;
const int maxDailyStepGoal = 50000;
const int fitnessHistoryDays = 400;

const List<({int days, int stars})> walkStreakMilestones =
    <({int days, int stars})>[
  (days: 7, stars: 20),
  (days: 30, stars: 60),
  (days: 100, stars: 150),
];

/// Milestones the current streak has reached. The key holds the day the streak
/// began, so each run earns each milestone once.
List<Json> dueWalkStreakRewards(Json streak) {
  final start = streak.filled('currentStreakStartDate');
  return <Json>[
    if (start != null)
      for (final milestone in walkStreakMilestones)
        if (streak.whole('currentStreak') >= milestone.days)
          <String, Object?>{
            'days': milestone.days,
            'stars': milestone.stars,
            'dedupeKey': 'walk_streak:${milestone.days}:$start',
            'label': '${milestone.days}-day walking streak',
          },
  ];
}

Json? nextWalkStreakMilestone(int currentStreak) {
  for (final milestone in walkStreakMilestones) {
    if (milestone.days > currentStreak) {
      return <String, Object?>{
        'days': milestone.days,
        'stars': milestone.stars
      };
    }
  }
  return null;
}

int clampDailyStepGoal(Object? raw) {
  final value = jsNumber(raw);
  if (!value.isFinite) return defaultDailyStepGoal;
  return (jsRound(value / 100) * 100).clamp(minDailyStepGoal, maxDailyStepGoal);
}

Json computeFitnessStreak({
  required String today,
  required Object? goalSteps,
  required Iterable<Json> days,
  required Iterable<String> activityDates,
}) {
  final goal = clampDailyStepGoal(goalSteps);
  final steps = <String, int>{};
  for (final day in days) {
    final count = day.numOrNull('steps')?.toInt();
    final date = day.text('date');
    if (count == null || date.compareTo(today) > 0) continue;
    steps[date] = math.max(steps[date] ?? 0, count);
  }
  final workouts = <String, int>{};
  for (final date in activityDates) {
    if (date.compareTo(today) > 0) continue;
    workouts.update(date, (n) => n + 1, ifAbsent: () => 1);
  }
  bool qualifies(String date) =>
      (steps[date] ?? 0) >= goal || (workouts[date] ?? 0) > 0;

  final todayDone = qualifies(today);
  var current = 0;
  String? start;
  var cursor = todayDone ? today : addCalendarDays(today, -1);
  while (qualifies(cursor)) {
    current++;
    start = cursor;
    cursor = addCalendarDays(cursor, -1);
  }

  final active = <String>{...steps.keys, ...workouts.keys}
      .where(qualifies)
      .toList()
    ..sort();
  var best = current;
  var run = 0;
  String? previous;
  for (final date in active) {
    run =
        previous != null && addCalendarDays(previous, 1) == date ? run + 1 : 1;
    best = math.max(best, run);
    previous = date;
  }

  return <String, Object?>{
    'goalSteps': goal,
    'currentStreak': current,
    'bestStreak': best,
    'todaySteps': steps[today],
    'todayDone': todayDone,
    'streakAtRisk': current > 0 && !todayDone,
    'currentStreakStartDate': start,
    'lastActiveDate': active.lastOrNull,
    'last7Days': <Json>[
      for (var back = 6; back >= 0; back--)
        () {
          final date = addCalendarDays(today, -back);
          return <String, Object?>{
            'date': date,
            'steps': steps[date],
            'activityCount': workouts[date] ?? 0,
            'done': qualifies(date),
          };
        }(),
    ],
  };
}
