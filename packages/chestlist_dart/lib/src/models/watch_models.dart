/// Pure Dart 3 watch-day merging aligned with ADR-069 (Intervals.icu & Huawei).
library;

class WatchDayRecord {
  const WatchDayRecord({
    required this.date,
    this.sleepMinutes,
    this.sleepScore,
    this.restingHr,
    this.steps,
    this.hasBedtime = false,
    this.source = 'huawei_api',
  });

  final String date; // YYYY-MM-DD (Asia/Manila)
  final int? sleepMinutes;
  final int? sleepScore;
  final int? restingHr;
  final int? steps;
  final bool hasBedtime;
  final String source; // manual | huawei_screenshot | huawei_export | huawei_api

  factory WatchDayRecord.fromJson(Map<String, dynamic> json) => WatchDayRecord(
        date: json['date'] as String,
        sleepMinutes: (json['sleepMinutes'] as num?)?.toInt(),
        sleepScore: (json['sleepScore'] as num?)?.toInt(),
        restingHr: (json['restingHr'] as num?)?.toInt(),
        steps: (json['steps'] as num?)?.toInt(),
        hasBedtime: (json['hasBedtime'] as bool?) ?? false,
        source: (json['source'] as String?) ?? 'huawei_api',
      );

  Map<String, Object?> toJson() => <String, Object?>{
        'date': date,
        'sleepMinutes': sleepMinutes,
        'sleepScore': sleepScore,
        'restingHr': restingHr,
        'steps': steps,
        'hasBedtime': hasBedtime,
        'source': source,
      };
}

class WatchWorkoutRecord {
  const WatchWorkoutRecord({
    required this.externalId,
    required this.activityDate,
    required this.kind,
    required this.startAtUtc,
    required this.durationMinutes,
    this.distanceMeters,
    this.steps,
  });

  final String externalId;
  final String activityDate;
  final String kind; // walk | run | hike | cycle | other
  final DateTime startAtUtc;
  final int durationMinutes;
  final int? distanceMeters;
  final int? steps;

  Map<String, Object?> toJson() => <String, Object?>{
        'externalId': externalId,
        'activityDate': activityDate,
        'kind': kind,
        'startAt': startAtUtc.toUtc().toIso8601String(),
        'durationMinutes': durationMinutes,
        'distanceMeters': distanceMeters,
        'steps': steps,
      };
}

class WatchDayMergeResult {
  const WatchDayMergeResult({
    required this.merged,
    required this.changed,
  });

  final WatchDayRecord merged;
  final bool changed;
}

/// Merges incoming watch telemetry with an existing stored day per ADR-069:
/// - Manual, screenshot, or export sleep (which carry bedtimes) are NEVER overwritten.
/// - Daily steps only move upward.
/// - Unchanged days return changed=false so callers skip redundant DB writes.
WatchDayMergeResult mergeWatchDay({
  WatchDayRecord? existing,
  required WatchDayRecord incoming,
}) {
  if (existing == null) {
    return WatchDayMergeResult(merged: incoming, changed: true);
  }

  final preserveExistingSleep = existing.sleepMinutes != null &&
      (existing.hasBedtime ||
          existing.source == 'manual' ||
          existing.source == 'huawei_screenshot' ||
          existing.source == 'huawei_export');

  final nextSleepMinutes = preserveExistingSleep
      ? existing.sleepMinutes
      : (incoming.sleepMinutes ?? existing.sleepMinutes);

  final nextSleepScore = preserveExistingSleep
      ? (existing.sleepScore ?? incoming.sleepScore)
      : (incoming.sleepScore ?? existing.sleepScore);

  final nextRestingHr = incoming.restingHr ?? existing.restingHr;

  int? nextSteps = existing.steps;
  if (incoming.steps != null) {
    if (existing.steps == null || incoming.steps! > existing.steps!) {
      nextSteps = incoming.steps;
    }
  }

  final changed = nextSleepMinutes != existing.sleepMinutes ||
      nextSleepScore != existing.sleepScore ||
      nextRestingHr != existing.restingHr ||
      nextSteps != existing.steps;

  return WatchDayMergeResult(
    merged: WatchDayRecord(
      date: existing.date,
      sleepMinutes: nextSleepMinutes,
      sleepScore: nextSleepScore,
      restingHr: nextRestingHr,
      steps: nextSteps,
      hasBedtime: existing.hasBedtime,
      source: preserveExistingSleep ? existing.source : incoming.source,
    ),
    changed: changed,
  );
}

/// Filters out workouts starting within 2 minutes of an already stored workout (ADR-069).
List<WatchWorkoutRecord> filterDuplicateWorkouts({
  required List<DateTime> existingStartTimesUtc,
  required List<WatchWorkoutRecord> incoming,
}) {
  final fresh = <WatchWorkoutRecord>[];
  for (final workout in incoming) {
    final isNearExisting = existingStartTimesUtc.any(
      (saved) => saved.difference(workout.startAtUtc).abs().inSeconds <= 120,
    );
    if (!isNearExisting) {
      fresh.add(workout);
    }
  }
  return fresh;
}
