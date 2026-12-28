import 'dart:convert';
import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

/// Server-side Intervals.icu wellness & workout reader implementing ADR-069.
class IntervalsSyncService {
  IntervalsSyncService({required http.Client client}) : _client = client;

  final http.Client _client;

  Future<Map<String, Object?>> syncWindow({
    required String apiKey,
    required String oldestDate,
    required String newestDate,
    Map<String, WatchDayRecord> existingByDate = const <String, WatchDayRecord>{},
    List<DateTime> existingWorkoutTimesUtc = const <DateTime>[],
  }) async {
    final authHeader = 'Basic ${base64Encode(utf8.encode('API_KEY:$apiKey'))}';
    final headers = <String, String>{
      'authorization': authHeader,
      'accept': 'application/json',
    };

    final wellnessUri = Uri.https(
      'intervals.icu',
      '/api/v1/athlete/0/wellness',
      <String, String>{'oldest': oldestDate, 'newest': newestDate},
    );
    final activitiesUri = Uri.https(
      'intervals.icu',
      '/api/v1/athlete/0/activities',
      <String, String>{'oldest': oldestDate, 'newest': newestDate},
    );

    final responses = await Future.wait<http.Response>(<Future<http.Response>>[
      _client.get(wellnessUri, headers: headers).timeout(const Duration(seconds: 10)),
      _client.get(activitiesUri, headers: headers).timeout(const Duration(seconds: 10)),
    ]);

    if (responses[0].statusCode == 401 || responses[0].statusCode == 403) {
      throw StateError('INTERVALS_KEY_REFUSED');
    }
    if (responses[0].statusCode != 200 || responses[1].statusCode != 200) {
      throw StateError('INTERVALS_SYNC_ERROR');
    }

    final wellnessList = jsonDecode(responses[0].body) as List<dynamic>;
    final updatedDays = <WatchDayRecord>[];

    for (final raw in wellnessList) {
      if (raw is! Map<String, dynamic>) continue;
      final date = (raw['id'] as String?)?.trim();
      if (date == null || date.length != 10) continue;

      final sleepSecs = (raw['sleepSecs'] as num?)?.toInt();
      final incoming = WatchDayRecord(
        date: date,
        sleepMinutes: sleepSecs == null || sleepSecs <= 0 ? null : (sleepSecs / 60).round(),
        sleepScore: (raw['sleepScore'] as num?)?.toInt(),
        restingHr: (raw['restingHR'] as num?)?.toInt(),
        steps: (raw['steps'] as num?)?.toInt(),
        source: 'huawei_api',
      );

      final merged = mergeWatchDay(
        existing: existingByDate[date],
        incoming: incoming,
      );
      if (merged.changed) {
        updatedDays.add(merged.merged);
      }
    }

    final activityList = jsonDecode(responses[1].body) as List<dynamic>;
    final parsedWorkouts = <WatchWorkoutRecord>[];
    for (final raw in activityList) {
      if (raw is! Map<String, dynamic>) continue;
      final id = raw['id']?.toString();
      final startLocal = raw['start_date'] as String?;
      final movingSecs = (raw['moving_time'] as num?)?.toInt() ??
          (raw['elapsed_time'] as num?)?.toInt();
      if (id == null || startLocal == null || movingSecs == null || movingSecs < 60) {
        continue;
      }
      final parsedStart = DateTime.tryParse(startLocal);
      if (parsedStart == null) continue;

      final rawType = ((raw['type'] as String?) ?? 'other').toLowerCase();
      final kind = rawType.contains('walk')
          ? 'walk'
          : rawType.contains('run')
              ? 'run'
              : rawType.contains('hike')
                  ? 'hike'
                  : rawType.contains('ride') || rawType.contains('cycl')
                      ? 'cycle'
                      : 'other';

      parsedWorkouts.add(
        WatchWorkoutRecord(
          externalId: 'intervals:$id',
          activityDate: startLocal.substring(0, 10),
          kind: kind,
          startAtUtc: parsedStart.toUtc(),
          durationMinutes: (movingSecs / 60).round().clamp(1, 1440),
          distanceMeters: (raw['distance'] as num?)?.round(),
          steps: (raw['steps'] as num?)?.toInt(),
        ),
      );
    }

    final freshWorkouts = filterDuplicateWorkouts(
      existingStartTimesUtc: existingWorkoutTimesUtc,
      incoming: parsedWorkouts,
    );

    return <String, Object?>{
      'daysUpdated': updatedDays.length,
      'workoutsAdded': freshWorkouts.length,
      'days': updatedDays.map((d) => d.toJson()).toList(),
      'workouts': freshWorkouts.map((w) => w.toJson()).toList(),
    };
  }
}
