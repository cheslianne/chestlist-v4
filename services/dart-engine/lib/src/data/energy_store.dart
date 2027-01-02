import 'package:chestlist_dart/chestlist_dart.dart';

import '../config.dart';
import '../security/crypto.dart';
import 'store.dart';
import 'supabase.dart';

/// Cycle settings with the logged periods.
typedef Cycle = ({Json settings, List<Json> logs});

const Json _noCycleSettings = <String, Object?>{
  'trackingEnabled': false,
  'avgCycleLength': 28,
  'avgPeriodLength': 5,
  'consentAcceptedAt': null,
};

const Map<String, String> _logColumns = <String, String>{
  'sleepMinutes': 'sleep_minutes',
  'bedtime': 'bedtime',
  'wakeTime': 'wake_time',
  'sleepScore': 'sleep_score',
  'sleepStages': 'sleep_stages',
  'restingHr': 'resting_hr',
  'stressScore': 'stress_score',
  'steps': 'steps',
  'energyLevel': 'energy_level',
  'recommendedCapacityMinutes': 'recommended_capacity_minutes',
  'mood': 'mood',
  'weather': 'weather',
  'moodReflection': 'mood_reflection',
  'source': 'source',
};

final Json _emptyLog = <String, Object?>{
  for (final key in _logColumns.keys) key: null,
  'moodReflection': '',
  'source': 'manual',
};

const Map<String, String> _movementColumns = <String, String>{
  'logDate': 'log_date',
  'steps': 'steps',
  'distanceMeters': 'distance_meters',
  'activeCalories': 'active_calories',
  'activeMinutes': 'active_minutes',
  'activeHours': 'active_hours',
  'stepsGoal': 'steps_goal',
  'activeCaloriesGoal': 'active_calories_goal',
  'activeMinutesGoal': 'active_minutes_goal',
  'activeHoursGoal': 'active_hours_goal',
};

/// Sleep, energy, movement and cycle days. Cycle notes are encrypted.
class EnergyStore extends Store {
  EnergyStore(super.db, super.userId, super.now, ServerConfig config)
      : _key = config.diaryEncryptionKey;

  final String _key;

  Where _days(String from, String to, [String column = 'log_date']) =>
      <String, Object>{...mine, column: between(from, to)};

  // Daily log ----------------------------------------------------------------

  Future<Json?> log(String date) async {
    final row = await db
        .find('daily_energy_logs', <String, Object>{...mine, 'log_date': date});
    return row == null ? null : _log(row);
  }

  /// Newest first.
  Future<List<Json>> logs(String from, String to) async =>
      (await db.selectAll('daily_energy_logs', _days(from, to),
              order: 'log_date.desc'))
          .map(_log)
          .toList();

  Future<Json> saveLog(String date, Json patch) async => _log(
        await db.upsert(
          'daily_energy_logs',
          _logRow(date, await log(date), patch),
          onConflict: 'user_id,log_date',
        ),
      );

  /// Saves many days at once. Each entry is a `logDate` with the fields to
  /// change; the rest of the day stays.
  Future<int> saveLogs(List<Json> days) async {
    if (days.isEmpty) return 0;
    final dates = days.map((d) => d.text('logDate')).toList()..sort();
    final saved = <String, Json>{
      for (final log in await logs(dates.first, dates.last))
        log.text('logDate'): log,
    };
    await _saveInParts('daily_energy_logs', 'user_id,log_date', <Json>[
      for (final day in days)
        _logRow(day.text('logDate'), saved[day['logDate']], day),
    ]);
    return days.length;
  }

  Json _logRow(String date, Json? saved, Json patch) => <String, Object?>{
        'user_id': userId,
        'log_date': date,
        ...toColumns(
            <String, Object?>{..._emptyLog, ...?saved, ...patch}, _logColumns),
        'updated_at': nowIso,
      };

  Json _log(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'logDate': '${row['log_date']}',
        'sleepMinutes': row.numOrNull('sleep_minutes'),
        'bedtime': shortTime(row['bedtime']),
        'wakeTime': shortTime(row['wake_time']),
        'sleepScore': row.numOrNull('sleep_score'),
        'sleepStages': row['sleep_stages'],
        'restingHr': row.numOrNull('resting_hr'),
        'stressScore': row.numOrNull('stress_score'),
        'steps': row.numOrNull('steps'),
        'energyLevel': row['energy_level'],
        'recommendedCapacityMinutes':
            row.numOrNull('recommended_capacity_minutes'),
        'mood': row['mood'],
        'weather': row['weather'],
        'moodReflection': row.text('mood_reflection'),
        'source': row['source'] ?? 'manual',
        'updatedAt':
            row.filled('updated_at') ?? row.filled('created_at') ?? nowIso,
      };

  Future<void> _saveInParts(
      String table, String onConflict, List<Json> rows) async {
    for (var i = 0; i < rows.length; i += 200) {
      await db.upsertAll(table, rows.skip(i).take(200).toList(),
          onConflict: onConflict);
    }
  }

  // Steps, workouts and movement -----------------------------------------------

  Future<List<Json>> stepHistory(String from, String to) async => <Json>[
        for (final row in await db.selectAll(
          'daily_energy_logs',
          <String, Object>{..._days(from, to), 'steps': notNull},
          columns: 'log_date,steps',
          order: 'log_date.asc',
        ))
          <String, Object?>{
            'date': '${row['log_date']}',
            'steps': row.numOrNull('steps')
          },
      ];

  /// Newest first.
  Future<List<Json>> activities(String from, String to) async => <Json>[
        for (final row in await db.selectAll(
          'fitness_activities',
          _days(from, to, 'activity_date'),
          order: 'start_at.desc,id.desc',
        ))
          <String, Object?>{
            'id': '${row['id']}',
            'externalId': '${row['external_id']}',
            'activityDate': '${row['activity_date']}',
            'kind': row['kind'],
            'startAt': '${row['start_at']}',
            'durationMinutes': row.numOrNull('duration_minutes') ?? 0,
            'distanceMeters': row.numOrNull('distance_meters'),
            'steps': row.numOrNull('steps'),
            'source': row['source'],
          },
      ];

  /// [found] come from the calculators, with the day under `date` or
  /// `activityDate`.
  Future<int> saveActivities(Iterable<Json> found, String source) async {
    final rows = <Json>[
      for (final activity in found)
        <String, Object?>{
          'user_id': userId,
          'external_id': activity['externalId'],
          'activity_date': activity['activityDate'] ?? activity['date'],
          'kind': activity['kind'],
          'start_at': activity['startAt'],
          'duration_minutes': activity['durationMinutes'],
          'distance_meters': activity['distanceMeters'],
          'steps': activity['steps'],
          'source': source,
        },
    ];
    await _saveInParts('fitness_activities', 'user_id,external_id', rows);
    return rows.length;
  }

  Future<int> stepGoal() async =>
      (await db.find('fitness_settings', mine, columns: 'daily_step_goal'))
          ?.whole('daily_step_goal') ??
      defaultDailyStepGoal;

  Future<void> saveStepGoal(int goal) => db.upsert(
        'fitness_settings',
        <String, Object?>{
          'user_id': userId,
          'daily_step_goal': goal,
          'updated_at': nowIso,
        },
        onConflict: 'user_id',
      );

  Future<List<Json>> movement(String from, String to) async => <Json>[
        for (final row in await db.select(
          'daily_movement',
          _days(from, to),
          order: 'log_date.asc',
        ))
          <String, Object?>{
            for (final MapEntry(:key, :value) in _movementColumns.entries)
              key: key == 'logDate' ? '${row[value]}' : row.numOrNull(value),
          },
      ];

  Future<int> saveMovement(List<Json> days) async {
    await _saveInParts('daily_movement', 'user_id,log_date', <Json>[
      for (final day in days)
        <String, Object?>{
          'user_id': userId,
          ...toColumns(day, _movementColumns),
          'source': 'huawei_api',
          'updated_at': nowIso,
        },
    ]);
    return days.length;
  }

  // Cycle ----------------------------------------------------------------------

  Future<Cycle> cycle() async {
    final (settings, logs) = await (cycleSettings(), cycleLogs()).wait;
    return (settings: settings, logs: logs);
  }

  Future<Cycle> cycleOrNone() async => (
        settings: await softly(cycleSettings(), _noCycleSettings),
        logs: await softly(cycleLogs(), const <Json>[]),
      );

  Future<Json> cycleSettings() async {
    final row = await db.find('cycle_settings', mine);
    return row == null ? _noCycleSettings : _settings(row);
  }

  Future<Json> saveCycleSettings(Json settings) async => _settings(
        await db.upsert(
          'cycle_settings',
          <String, Object?>{
            'user_id': userId,
            'tracking_enabled': settings['trackingEnabled'],
            'avg_cycle_length': settings['avgCycleLength'],
            'avg_period_length': settings['avgPeriodLength'],
            'consent_accepted_at': settings['consentAcceptedAt'],
            'updated_at': nowIso,
          },
          onConflict: 'user_id',
        ),
      );

  Json _settings(Json row) => <String, Object?>{
        'trackingEnabled': row.flag('tracking_enabled'),
        'avgCycleLength': row.numOrNull('avg_cycle_length') ?? 28,
        'avgPeriodLength': row.numOrNull('avg_period_length') ?? 5,
        'consentAcceptedAt': row.filled('consent_accepted_at'),
      };

  /// Newest first.
  Future<List<Json>> cycleLogs() async =>
      (await db.select('cycle_logs', mine, order: 'period_start_date.desc'))
          .map(_period)
          .toList();

  Future<Json> saveCycleLog(Json input) async {
    final notes = input.text('notes').trim();
    return _period(
      await db.upsert(
        'cycle_logs',
        <String, Object?>{
          'user_id': userId,
          'period_start_date': input['periodStartDate'],
          'period_end_date': input['periodEndDate'],
          'notes_ciphertext': notes.isEmpty ? null : encryptText(notes, _key),
          'source': 'manual',
        },
        onConflict: 'user_id,period_start_date',
      ),
    );
  }

  Future<bool> deleteCycleLog(String id) => remove('cycle_logs', id);

  Json _period(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'periodStartDate': '${row['period_start_date']}',
        'periodEndDate': row.filled('period_end_date'),
        if (openText(row.filled('notes_ciphertext'), _key)
            case final String notes)
          'notes': notes,
        'source': row['source'] == 'huawei_api' ? 'huawei_api' : 'manual',
        'createdAt': '${row['created_at']}',
      };

  // Saved plans and reports ------------------------------------------------------

  Future<void> saveInsight(String kind, String from, String to, Json payload) =>
      db.insert('ai_energy_insights', <String, Object?>{
        'user_id': userId,
        'kind': kind,
        'window_start': from,
        'window_end': to,
        'payload': payload,
        'applied': false,
      });

  Future<Object?> latestInsight(String kind) async => (await db.select(
        'ai_energy_insights',
        <String, Object>{...mine, 'kind': kind},
        order: 'created_at.desc',
        limit: 1,
      ))
          .firstOrNull?['payload'];
}

/// Focus minutes that suit a day.
int dayCapacity(Cycle cycle, String date,
        {Object? energyLevel, num? sleepMinutes}) =>
    computeDailyFocusCapacityMinutes(
      energyLevel: energyLevel as String?,
      sleepMinutes: sleepMinutes,
      cyclePhase: computeCycleStatus(date, cycle.settings, cycle.logs)['phase']
          as String?,
    );

/// A day read from the watch, ready to save: only what it measured, with the
/// capacity that follows.
Json watchDay(Json day, Json? saved, Cycle cycle) {
  final date = day.text('logDate');
  return <String, Object?>{
    ...withoutNulls(day),
    'recommendedCapacityMinutes': dayCapacity(
      cycle,
      date,
      energyLevel: saved?['energyLevel'],
      sleepMinutes:
          day.numOrNull('sleepMinutes') ?? saved?.numOrNull('sleepMinutes'),
    ),
  };
}

/// Workouts that start within two minutes of a saved one are the same walk.
Iterable<Json> newWorkouts(Iterable<Json> found, List<Json> saved) {
  final starts = <DateTime>[
    for (final a in saved)
      if (DateTime.tryParse(a.text('startAt')) case final DateTime at) at,
  ];
  return found.where((a) {
    final at = DateTime.tryParse(a.text('startAt'));
    return at == null ||
        !starts
            .any((t) => t.difference(at).abs() <= const Duration(minutes: 2));
  });
}
