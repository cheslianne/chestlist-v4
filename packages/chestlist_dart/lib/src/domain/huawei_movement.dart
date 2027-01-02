library;

import 'dart:math' as math;

import 'huawei.dart';
import 'js_compat.dart';

/// Huawei daily movement, rings and year totals (ADR-047, ADR-068).

const String huaweiDailyPolymerizeUrl =
    'https://health-api.cloud.huawei.com/healthkit/v2/sampleSet:dailyPolymerize';
const String huaweiDailySummaryType = 'com.huawei.daily_activity_summary';
const String huaweiDistanceType = 'com.huawei.continuous.distance.delta';
const String huaweiCaloriesType = 'com.huawei.continuous.calories.burnt';

const int _maxMeters = 500000;
const int _maxCalories = 20000;

/// Field on a movement day: Huawei's names for it and the largest value kept.
const Map<String, (List<String>, int)> _summaryFields =
    <String, (List<String>, int)>{
  'steps': (<String>['steps', 'step'], 200000),
  'distanceMeters': (<String>['distance', 'distanceMeters'], _maxMeters),
  'activeCalories': (
    <String>['activeCalories', 'active_calories', 'calories'],
    _maxCalories
  ),
  'activeMinutes': (
    <String>['exerciseTime', 'exercise_time', 'activeMinutes'],
    1440
  ),
  'activeHours': (<String>['activeHours', 'active_hours'], 24),
  'stepsGoal': (<String>['stepsGoal', 'steps_goal'], 200000),
  'activeCaloriesGoal': (
    <String>['activeCaloriesGoal', 'active_calories_goal'],
    _maxCalories
  ),
  'activeMinutesGoal': (
    <String>['exerciseTimeGoal', 'exercise_time_goal'],
    1440
  ),
  'activeHoursGoal': (<String>['activeHoursGoal', 'active_hours_goal'], 24),
};

int? _capped(num? value, int max) =>
    value == null || value < 0 ? null : math.min(max, jsRound(value));

/// Movement per day. The daily summary wins over summed samples.
List<Json> parseHuaweiMovementDays(Iterable<Object?> payloads) {
  final days = <String, Json>{};
  final meters = <String, num>{};
  final calories = <String, num>{};
  Json dayRow(String date) => days.putIfAbsent(
        date,
        () => <String, Object?>{
          'logDate': date,
          for (final key in _summaryFields.keys) key: null,
        },
      );
  num? first(Map<String, num> fields, List<String> names) =>
      names.map((name) => fields[name]).nonNulls.firstOrNull;

  for (final point in collectHuaweiPoints(payloads)) {
    final date = point.day;
    if (date == null) continue;
    void sum(Map<String, num> totals, List<String> names) {
      final value = first(point.fields, names);
      if (value != null && value >= 0) {
        totals.update(date, (n) => n + value, ifAbsent: () => value);
      }
    }

    if (point.type.contains('daily_activity_summary')) {
      final row = dayRow(date);
      _summaryFields.forEach((key, field) {
        row[key] = _capped(first(point.fields, field.$1), field.$2) ?? row[key];
      });
    } else if (point.type.contains('distance')) {
      sum(meters, <String>['distance', 'distance_delta', 'distance_total']);
    } else if (point.type.contains('calories.burnt')) {
      sum(calories, <String>['calories', 'calories_total', 'calories_burnt']);
    }
  }
  void fill(Map<String, num> totals, String key, int max) =>
      totals.forEach((date, total) {
        final row = dayRow(date);
        if (total > 0) row[key] ??= _capped(total, max);
      });
  fill(meters, 'distanceMeters', _maxMeters);
  fill(calories, 'activeCalories', _maxCalories);
  return stableSorted(
    days.values,
    (a, b) => a.text('logDate').compareTo(b.text('logDate')),
  );
}

/// Steps, active calories and active minutes against their goals. The Chestlist
/// step goal wins over Huawei's.
List<Json> movementRings(Json day, [int? stepGoal]) {
  Json ring(String key, String label, String unit, num? rawGoal) {
    final value = day.numOrNull(key) ?? 0;
    final goal = rawGoal != null && rawGoal > 0 ? rawGoal : null;
    return <String, Object?>{
      'key': key,
      'label': label,
      'unit': unit,
      'value': value,
      'goal': goal,
      'progress': goal == null ? null : math.min(1, value / goal),
    };
  }

  return <Json>[
    ring('steps', 'Steps', 'steps', stepGoal ?? day.numOrNull('stepsGoal')),
    ring('activeCalories', 'Active calories', 'kcal',
        day.numOrNull('activeCaloriesGoal')),
    ring('activeMinutes', 'Active minutes', 'min',
        day.numOrNull('activeMinutesGoal')),
  ];
}

/// Steps, kilometres, goal days and bests for one year.
Json movementYearTotals(
  int year,
  Iterable<Json> days,
  Iterable<Json> activities, [
  int? stepGoal,
]) {
  double km(num meters) => jsRound(meters / 1000 * 10) / 10;
  final prefix = '$year-';
  var steps = 0;
  num meters = 0;
  var goalDays = 0;
  Json? best;
  for (final day in days.where((d) => d.text('logDate').startsWith(prefix))) {
    final count = day.whole('steps');
    steps += count;
    meters += day.numOrNull('distanceMeters') ?? 0;
    final goal = stepGoal ?? day.whole('stepsGoal');
    if (goal != 0 && count >= goal) goalDays++;
    if (count > 0 && count > (best?.whole('steps') ?? 0)) {
      best = <String, Object?>{'date': day['logDate'], 'steps': count};
    }
  }
  num walked = 0;
  num ran = 0;
  Json? longest;
  for (final workout
      in activities.where((a) => a.text('activityDate').startsWith(prefix))) {
    final length = workout.numOrNull('distanceMeters') ?? 0;
    final kind = workout['kind'];
    if (kind == 'walk' || kind == 'hike') {
      walked += length;
      if (length > 0 && length / 1000 > (longest?.numOrNull('km') ?? 0)) {
        longest = <String, Object?>{
          'date': workout['activityDate'],
          'km': km(length),
          'minutes': workout['durationMinutes'],
        };
      }
    } else if (kind == 'run') {
      ran += length;
    }
  }
  return <String, Object?>{
    'year': year,
    'totalSteps': steps,
    'totalKm': km(meters),
    'walkingKm': km(walked),
    'runningKm': km(ran),
    'goalDays': goalDays,
    'bestStepDay': best,
    'longestWalk': longest,
  };
}
