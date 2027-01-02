import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/companion_store.dart';
import '../data/energy_store.dart';

/// The walking streak, always measured against today in Manila, so looking at
/// an older day never changes it. Milestones give Stars once per streak.
Future<Json> fitnessDashboard(
  EnergyStore energy,
  CompanionStore companion,
  String today,
) async {
  final from = addCalendarDays(today, 1 - fitnessHistoryDays);
  final (goal, days, activities) = await (
    energy.stepGoal(),
    energy.stepHistory(from, today),
    energy.activities(from, today),
  ).wait;
  final streak = computeFitnessStreak(
    today: today,
    goalSteps: goal,
    days: days,
    activityDates: activities.map((a) => a.text('activityDate')),
  );
  final rewards = <Json>[];
  for (final due in dueWalkStreakRewards(streak)) {
    try {
      final added = await companion.addReward(
        kind: 'walk_streak',
        stars: due.whole('stars'),
        label: due.text('label'),
        dedupeKey: due.text('dedupeKey'),
      );
      if (added) {
        rewards
            .add(<String, Object?>{'days': due['days'], 'stars': due['stars']});
      }
    } on Exception {
      // Stars are a bonus; the streak still shows.
    }
  }
  return <String, Object?>{
    'settings': <String, Object?>{'dailyStepGoal': goal},
    'streak': streak,
    'recentActivities': activities.take(5).toList(),
    'nextMilestone': nextWalkStreakMilestone(streak.whole('currentStreak')),
    'newRewards': rewards,
  };
}
