library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Huawei watch data that arrives through Intervals.icu (ADR-069). Unknown
/// shapes give nothing and never throw.

int? _inRange(Object? raw, int min, int max) {
  if (raw is! num || !raw.isFinite) return null;
  final value = jsRound(raw);
  return value >= min && value <= max ? value : null;
}

/// `GET /athlete/0/wellness`: one record per day. Days without data are left out.
List<Json> parseIntervalsWellness(Object? payload) {
  final days = <Json>[];
  for (final row in payload is List ? jsonRows(payload) : const <Json>[]) {
    final id = row['id'];
    if (id is! String || !isoDatePattern.hasMatch(id)) continue;
    final seconds = _inRange(row['sleepSecs'], 60, 24 * 3600);
    final day = <String, Object?>{
      'logDate': id,
      'sleepMinutes': seconds == null ? null : jsRound(seconds / 60),
      'sleepScore': _inRange(row['sleepScore'], 1, 100),
      'restingHr': _inRange(row['restingHR'], 30, 220),
      'steps': _inRange(row['steps'], 1, 200000),
    };
    if (day.values.nonNulls.length > 1) days.add(day);
  }
  return stableSorted(
      days, (a, b) => a.text('logDate').compareTo(b.text('logDate')));
}

String _workoutKind(String type) {
  final lower = type.toLowerCase();
  if (lower.contains('hik')) return 'hike';
  if (lower.contains('walk')) return 'walk';
  if (lower.contains('run')) return 'run';
  if (lower.contains('ride') || lower.contains('cycl')) return 'cycle';
  return 'other';
}

/// `GET /athlete/0/activities`. Routes and heart rate are not read.
List<Json> parseIntervalsActivities(Object? payload) {
  final workouts = <Json>[];
  for (final row in payload is List ? jsonRows(payload) : const <Json>[]) {
    final rawId = row['id'];
    final id = rawId is String || rawId is num ? '$rawId' : '';
    // `start_date` is UTC; the local time has no zone and is a Manila time.
    final utc = row['start_date'];
    final local = row['start_date_local'];
    final start = utc is String
        ? DateTime.tryParse(utc)
        : local is String
            ? DateTime.tryParse(
                '${local.replaceFirst(RegExp(r'Z$'), '')}+08:00')
            : null;
    final seconds = _inRange(row['moving_time'], 1, 24 * 3600) ??
        _inRange(row['elapsed_time'], 1, 24 * 3600);
    if (id.isEmpty || start == null || seconds == null) continue;
    final type = row['type'];
    workouts.add(<String, Object?>{
      'externalId': takeChars('icu:$id', 120),
      'activityDate': manilaDateOf(start),
      'kind': _workoutKind(type is String ? type : ''),
      'startAt': isoMillis(start),
      'durationMinutes': math.max(1, jsRound(seconds / 60)),
      'distanceMeters': _inRange(row['distance'], 1, 1000000),
    });
  }
  return workouts;
}

/// What to change in a [saved] day, or null for nothing. Sleep she typed, from a
/// screenshot, or with a bedtime stays. Steps only go up.
Json? mergeIntervalsDay(Json day, Json? saved) {
  final had = saved ?? const <String, Object?>{};
  final fromWatch = had['source'] == 'huawei_api';
  final sleepOpen = had['sleepMinutes'] == null ||
      (fromWatch && had.filled('bedtime') == null);
  final minutes = day.numOrNull('sleepMinutes');
  final score = day.numOrNull('sleepScore');
  // Intervals.icu adds naps to the day's total but not to the night's score, so
  // the lower number saved earlier is the night sleep to keep.
  final napAdded = fromWatch &&
      had['sleepMinutes'] != null &&
      minutes != null &&
      minutes > had.numOrNull('sleepMinutes')! &&
      score != null &&
      score == had['sleepScore'];
  final takeSleep = sleepOpen && !napAdded && minutes != null;
  final heart = day['restingHr'];
  final steps = day.numOrNull('steps');

  final patch = <String, Object?>{
    if (takeSleep && minutes != had['sleepMinutes']) 'sleepMinutes': minutes,
    if (takeSleep && score != null && score != had['sleepScore'])
      'sleepScore': score,
    if (heart != null &&
        heart != had['restingHr'] &&
        (had['restingHr'] == null || fromWatch))
      'restingHr': heart,
    if (steps != null && steps > (had.numOrNull('steps') ?? 0)) 'steps': steps,
  };
  if (patch.isEmpty) return null;
  // The label describes the sleep: keep it when the saved sleep is hers.
  if (sleepOpen) patch['source'] = 'huawei_api';
  return patch;
}
