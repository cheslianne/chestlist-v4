library;

import 'dart:math' as math;

import 'dates.dart';
import 'huawei_export.dart';
import 'js_compat.dart';

/// Huawei Health Kit sign-in, imports and cloud samples (ADR-018, ADR-047,
/// ADR-068). Unknown shapes give nothing and never throw.

const String huaweiOauthAuthorizeUrl =
    'https://oauth-login.cloud.huawei.com/oauth2/v3/authorize';
const String huaweiOauthTokenUrl =
    'https://oauth-login.cloud.huawei.com/oauth2/v3/token';
const String huaweiHealthkitPolymerizeUrl =
    'https://health-api.cloud.huawei.com/healthkit/v1/sampleSet:polymerize';
const List<String> huaweiCloudDataTypes = <String>[
  'com.huawei.continuous.steps.delta',
];

/// Only data Huawei opens to individual developers. Asking for sleep, heart
/// rate, stress or cycle data gets the whole application rejected.
const List<String> huaweiMinScopes = <String>[
  'https://www.huawei.com/healthkit/step.read',
  'https://www.huawei.com/healthkit/distance.read',
  'https://www.huawei.com/healthkit/calories.read',
  'https://www.huawei.com/healthkit/dailyactivitysummary.read',
  'https://www.huawei.com/healthkit/activityrecord.read',
];

const List<String> _stageKeys = <String>[
  'deepMin',
  'lightMin',
  'remMin',
  'awakeMin'
];
final RegExp _clock = RegExp(r'^([01]\d|2[0-3]):[0-5]\d$');

/// Keeps values inside the ranges of a daily energy log; anything else is null.
Json normalizeHuaweiDayMetrics(Json raw) {
  int? within(Object? value, int min, int max) {
    if (value is! num || !value.isFinite) return null;
    final rounded = jsRound(value);
    return rounded < min || rounded > max ? null : rounded;
  }

  String? clock(Object? value) {
    if (value is! String) return null;
    final text = takeChars(value.trim(), 5);
    return _clock.hasMatch(text) ? text : null;
  }

  final rawStages = raw['sleepStages'];
  final stages = <String, Object?>{
    if (rawStages is Map)
      for (final key in _stageKeys)
        if (within(rawStages[key], 0, 1440) case final int minutes)
          key: minutes,
  };
  return <String, Object?>{
    'logDate': raw['logDate'],
    'sleepMinutes': within(raw['sleepMinutes'], 0, 1440),
    'bedtime': clock(raw['bedtime']),
    'wakeTime': clock(raw['wakeTime']),
    'sleepScore': within(raw['sleepScore'], 0, 100),
    'sleepStages': stages.isEmpty ? null : stages,
    'restingHr': within(raw['restingHr'], 30, 220),
    'stressScore': within(raw['stressScore'], 0, 100),
    'steps': within(raw['steps'], 0, 200000),
  };
}

String buildHuaweiAuthorizeUrl({
  required String clientId,
  required String redirectUri,
  required String state,
}) {
  final query = Uri(queryParameters: <String, String>{
    'response_type': 'code',
    'client_id': clientId,
    'redirect_uri': redirectUri,
    'scope': huaweiMinScopes.join(' '),
    'access_type': 'offline',
    'state': state,
  }).query;
  return '$huaweiOauthAuthorizeUrl?$query';
}

/// Seconds or milliseconds as milliseconds, or null.
num? _looseMs(num? raw) =>
    raw == null || raw <= 0 ? null : (raw < 1e12 ? raw * 1000 : raw);

String? _dateOfTimestamp(num? raw) {
  final ms = _looseMs(raw);
  if (ms == null || ms > 8.64e15 - 28800000) return null;
  final date = manilaDateOfMs(ms);
  final year = int.parse(date.split('-').first);
  return year < 2018 || year > 2100 ? null : date;
}

String? _parseDate(Object? raw) {
  if (raw is String) {
    final text = raw.trim();
    final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(text) ??
        RegExp(r'^(\d{4})(\d{2})(\d{2})$').firstMatch(text);
    if (match != null) return '${match[1]}-${match[2]}-${match[3]}';
    return _dateOfTimestamp(DateTime.tryParse(text)?.millisecondsSinceEpoch);
  }
  if (raw is num) {
    if (raw >= 20180101 && raw <= 21001231 && raw == raw.truncate()) {
      return _parseDate('${raw.toInt()}');
    }
    return _dateOfTimestamp(raw);
  }
  return null;
}

/// Accepts Chestlist's compact summary, one raw file from the Huawei export, or
/// a hand-made list of days. Returns daily metrics and workouts.
({List<Json> days, List<Json> activities}) parseHuaweiImport(Object? rawJson) {
  if (rawJson is Map && rawJson['format'] == huaweiSummaryFormat) {
    return _fromSummary(rawJson.cast<String, Object?>());
  }
  if (looksLikeRawHuaweiExport(rawJson)) {
    return _fromSummary(
        (HuaweiExportAccumulator()..addRecords(rawJson)).finish());
  }
  return (days: _parseGenericDays(rawJson), activities: const <Json>[]);
}

({List<Json> days, List<Json> activities}) _fromSummary(Json summary) {
  final days = summary
      .rows('days')
      .where(
          (d) => d['date'] is String && isoDatePattern.hasMatch(d.text('date')))
      .map((d) => normalizeHuaweiDayMetrics(<String, Object?>{
            ...d,
            'logDate': d['date'],
            'sleepScore': null,
            'sleepStages': <String, Object?>{
              for (final key in _stageKeys) key: d[key]
            },
          }))
      .where((d) => <String>[
            'sleepMinutes',
            'steps',
            'restingHr',
            'stressScore'
          ].any((key) => d[key] != null));
  return (
    days: stableSorted(
            days, (a, b) => b.text('logDate').compareTo(a.text('logDate')))
        .take(maxSummaryDays)
        .toList(),
    activities: summary
        .rows('activities')
        .map(_summaryActivity)
        .nonNulls
        .take(maxSummaryActivities)
        .toList(),
  );
}

Json? _summaryActivity(Json raw) {
  final rawId = raw['externalId'];
  final id = rawId is String ? takeChars(rawId.trim(), 120) : '';
  final date = raw['date'];
  final rawStart = raw['startAt'];
  final start = rawStart is String ? DateTime.tryParse(rawStart) : null;
  final rawDuration = raw['durationMinutes'];
  final duration = rawDuration is num ? jsRound(rawDuration) : 0;
  if (id.isEmpty ||
      date is! String ||
      !isoDatePattern.hasMatch(date) ||
      start == null ||
      duration < 1 ||
      duration > 1440) {
    return null;
  }
  int? upTo(Object? value, int max) =>
      value is num && value > 0 && value <= max ? jsRound(value) : null;
  return <String, Object?>{
    'externalId': id,
    'date': date,
    'kind': const <String>{'walk', 'run', 'hike', 'cycle'}.contains(raw['kind'])
        ? raw['kind']
        : 'other',
    'startAt': isoMillis(start),
    'durationMinutes': duration,
    'distanceMeters': upTo(raw['distanceMeters'], 500000),
    'steps': upTo(raw['steps'], 200000),
  };
}

class _GenericDay {
  final Json values = <String, Object?>{};
  final Json stages = <String, Object?>{};
  final List<num> heart = <num>[];
  final List<num> stress = <num>[];
}

List<Json> _parseGenericDays(Object? rawJson) {
  final byDate = <String, _GenericDay>{};

  Object? first(Json row, List<String> keys) =>
      keys.map((key) => row[key]).nonNulls.firstOrNull;

  void ingest(Json record) {
    num? time(List<String> keys) => looseNumber(first(record, keys));
    final startMs = time(<String>['startTime', 'fallAsleepTime', 'start_time']);
    final endMs = time(<String>['endTime', 'wakeupTime', 'end_time']);
    final date = _parseDate(
          first(record, <String>['logDate', 'date', 'recordDay', 'day']),
        ) ??
        _dateOfTimestamp(endMs) ??
        _dateOfTimestamp(startMs);
    record.rows('samplePoints').forEach(ingest);
    if (date == null) return;
    final day = byDate.putIfAbsent(date, _GenericDay.new);

    // Huawei often stores the details as JSON text inside `value`.
    final detail = <String, Object?>{
      ...record,
      ...?embeddedObject(record['value'])
    };
    num? pick(List<String> keys) => looseNumber(first(detail, keys));

    final hours = pick(<String>['sleepHours', 'sleep_hours']);
    final sleep = pick(<String>[
          'sleepMinutes',
          'allSleepTime',
          'totalSleepTime',
          'sleep_minutes',
          'sleepTime',
        ]) ??
        (hours == null ? null : jsRound(hours * 60));
    if (sleep != null && sleep > 0 && sleep <= 1440) {
      day.values['sleepMinutes'] =
          math.max(day.values.whole('sleepMinutes'), jsRound(sleep));
    }
    final score = pick(<String>['sleepScore', 'sleep_score', 'score']);
    if (score != null && score >= 1 && score <= 100 && sleep != null) {
      day.values['sleepScore'] = jsRound(score);
    }
    const stageAliases = <String, List<String>>{
      'deepMin': <String>['deepMin', 'deepSleepTime', 'deep_sleep_time'],
      'lightMin': <String>['lightMin', 'shallowSleepTime', 'lightSleepTime'],
      'remMin': <String>['remMin', 'dreamTime', 'remSleepTime'],
      'awakeMin': <String>['awakeMin', 'awakeTime', 'wakeUpTime'],
    };
    stageAliases.forEach((key, aliases) {
      final minutes = pick(aliases);
      if (minutes != null && minutes >= 0) day.stages[key] = jsRound(minutes);
    });
    void clock(String key, num? at) {
      final ms = _looseMs(at);
      if (detail[key] is String) {
        day.values[key] = detail[key];
      } else if (ms != null && sleep != null) {
        day.values[key] = manilaClockOfMs(ms);
      }
    }

    clock('bedtime', startMs);
    clock('wakeTime', endMs);
    final steps = pick(<String>['steps', 'step', 'totalSteps', 'stepCount']);
    if (steps != null && steps >= 0 && steps <= 200000) {
      day.values['steps'] = math.max(day.values.whole('steps'), jsRound(steps));
    }
    final heart = pick(
      <String>['restingHr', 'resting_hr', 'restHeartRate', 'avgHeartRate'],
    );
    if (heart != null && heart >= 30 && heart <= 220) day.heart.add(heart);
    final stress =
        pick(<String>['stressScore', 'stress_score', 'avgStress', 'stress']);
    if (stress != null && stress >= 1 && stress <= 100) day.stress.add(stress);
  }

  void visit(Object? node) {
    if (node is List) return node.forEach(visit);
    if (node is! Map) return;
    for (final key in const <String>['data', 'records', 'days', 'sampleSets']) {
      if (node[key] is List) return visit(node[key]);
    }
    ingest(node.cast<String, Object?>());
  }

  visit(rawJson);
  double? average(List<num> list) =>
      list.isEmpty ? null : list.fold<num>(0, (a, b) => a + b) / list.length;
  final days = <Json>[
    for (final MapEntry(key: date, value: day) in byDate.entries)
      if (day.values['sleepMinutes'] != null ||
          day.values['steps'] != null ||
          day.heart.isNotEmpty ||
          day.stress.isNotEmpty)
        normalizeHuaweiDayMetrics(<String, Object?>{
          ...day.values,
          'logDate': date,
          'sleepStages': day.stages,
          'restingHr': average(day.heart),
          'stressScore': average(day.stress),
        }),
  ];
  return stableSorted(
          days, (a, b) => b.text('logDate').compareTo(a.text('logDate')))
      .take(90)
      .toList();
}

// Health Kit cloud responses.

typedef HuaweiPoint = ({
  String type,
  num? startMs,
  num? endMs,
  String? day,
  Map<String, num> fields,
});

/// Huawei sends nanoseconds; milliseconds, microseconds and seconds also work.
int? _epochMs(Object? raw) {
  final value = raw is num || raw is String ? jsNumber(raw) : double.nan;
  if (!value.isFinite || value <= 0) return null;
  if (value > 1e17) return jsRound(value / 1e6);
  if (value > 1e14) return jsRound(value / 1e3);
  return jsRound(value < 1e11 ? value * 1e3 : value);
}

num? _fieldNumber(Json field) {
  for (final key in const <String>[
    'integerValue',
    'floatValue',
    'longValue',
    'intValue',
  ]) {
    final value = looseNumber(field[key]);
    if (value != null) return value;
  }
  return null;
}

String? _isoDay(Object? raw) {
  final match =
      RegExp(r'^(\d{4})-?(\d{2})-?(\d{2})$').firstMatch('${raw ?? ''}'.trim());
  return match == null ? null : '${match[1]}-${match[2]}-${match[3]}';
}

/// Every sample point inside `group[].sampleSet[]`, `sampleSet[]` or
/// `samplePoints[]`.
List<HuaweiPoint> collectHuaweiPoints(Iterable<Object?> payloads) {
  final points = <HuaweiPoint>[];
  for (final payload in jsonRows(payloads)) {
    final sets = <Json>[
      for (final group in payload.rows('group')) ...group.rows('sampleSet'),
      ...payload.rows('sampleSet'),
      if (payload['samplePoints'] is List) payload,
    ];
    for (final point in sets.expand((set) => set.rows('samplePoints'))) {
      final type = point['dataTypeName'];
      if (type is! String) continue;
      final startMs = _epochMs(point['startTime']);
      points.add((
        type: type,
        startMs: startMs,
        endMs: _epochMs(point['endTime']) ?? startMs,
        day: _isoDay(point['day'] ?? point['recordDay']) ??
            (startMs == null ? null : manilaDateOfMs(startMs)),
        fields: <String, num>{
          for (final field in point.rows('value'))
            if (field['fieldName'] is String)
              if (_fieldNumber(field) case final num value)
                field.text('fieldName'): value,
        },
      ));
    }
  }
  return points;
}

num? _firstField(Map<String, num> fields, List<String> names) =>
    names.map((name) => fields[name]).nonNulls.firstOrNull;

/// Daily metrics from `sampleSet:polymerize` responses, with the same rules as
/// the export reader.
List<Json> parseHuaweiCloudSamples(Iterable<Object?> payloads) {
  const stages = <int, String>{1: 'light', 2: 'rem', 3: 'deep', 4: 'awake'};
  final days = HuaweiExportAccumulator();
  for (final point in collectHuaweiPoints(payloads)) {
    final (:type, :startMs, :endMs, day: _, :fields) = point;
    if (startMs == null || endMs == null) continue;
    num? any(List<String> names) =>
        _firstField(fields, names) ?? fields.values.firstOrNull;
    if (type.contains('steps')) {
      final steps = _firstField(fields, <String>['steps_delta', 'steps']);
      if (steps != null) days.addStepDelta(startMs, endMs, steps);
    } else if (type.contains('sleep.fragment')) {
      final stage = stages[fields['sleep_state']?.toInt()];
      if (stage != null) days.addSleepSegment(startMs, endMs, stage);
    } else if (type.contains('resting_heart_rate')) {
      final bpm = any(
        <String>['resting_heart_rate', 'rest_heart_rate', 'bpm', 'avg', 'last'],
      );
      if (bpm != null) days.addRestingHr(endMs, bpm);
    } else if (type.contains('stress')) {
      final score = any(
        <String>[
          'score',
          'stress_score',
          'stress_avg',
          'avg',
          'stress',
          'last'
        ],
      );
      if (score != null) days.addStress(endMs, score);
    }
  }
  return _fromSummary(days.finish()).days;
}

String _countShapes(Iterable<String> shapes, String empty) {
  final counts = <String, int>{};
  for (final shape in shapes) {
    counts.update(shape, (n) => n + 1, ifAbsent: () => 1);
  }
  return counts.isEmpty
      ? empty
      : counts.entries.map((e) => '${e.key} x${e.value}').join('; ');
}

/// Data types and field names only, never values, so a first sync can be
/// checked without logging health data.
String describeHuaweiCloudPayloadShape(Iterable<Object?> payloads) =>
    _countShapes(
      collectHuaweiPoints(payloads).map(
        (p) => '${p.type}[${(p.fields.keys.toList()..sort()).join(',')}]',
      ),
      'no sample points',
    );

/// The workout kind from its name, then from its speed.
String inferActivityKind({
  required String name,
  required int durationMinutes,
  required num? distanceMeters,
  required num? steps,
}) {
  final lower = name.toLowerCase();
  bool has(String pattern) => RegExp(pattern).hasMatch(lower);
  if (has('hik')) return 'hike';
  if (has('walk')) return 'walk';
  if (has('run|jog')) return 'run';
  if (has('cycl|bik|ride')) return 'cycle';
  if (distanceMeters == null || distanceMeters <= 0) return 'other';
  final speed = distanceMeters / 1000 / (durationMinutes / 60);
  if ((steps ?? 0) > 0) {
    return speed < 7.5
        ? 'walk'
        : speed < 20
            ? 'run'
            : 'other';
  }
  return speed >= 8 ? 'cycle' : 'other';
}

Iterable<Json> _activityRecords(Iterable<Object?> payloads) =>
    jsonRows(payloads).expand((payload) => payload.rows('activityRecord'));

Json _summaryOf(Json record) {
  final summary = record['activitySummary'];
  return summary is Map
      ? summary.cast<String, Object?>()
      : const <String, Object?>{};
}

int? _summaryValue(Json record, String type, List<String> fields) {
  for (final entry in _summaryOf(record).rows('dataSummary')) {
    final name = entry['dataTypeName'];
    if (name is! String || !name.contains(type)) continue;
    for (final field in entry.rows('value')) {
      final value = _fieldNumber(field);
      final fieldName = field['fieldName'];
      if (value != null &&
          (fieldName is! String || fields.contains(fieldName))) {
        return value > 0 ? jsRound(value) : null;
      }
    }
  }
  return null;
}

/// Workouts from `activityRecords` responses, without GPS or heart rate.
List<Json> parseHuaweiCloudActivities(Iterable<Object?> payloads) {
  final workouts = <String, Json>{};
  for (final record in _activityRecords(payloads)) {
    final startMs = _epochMs(record['startTime']);
    final endMs = _epochMs(record['endTime']);
    if (startMs == null || endMs == null || endMs <= startMs) continue;
    final active = record['activeTime'];
    final length = active is num && active > 0 ? active : endMs - startMs;
    final minutes = math.max(1, jsRound(length / 60000));
    if (minutes > 1440) continue;
    final distance = _summaryValue(
        record, 'distance', <String>['distance', 'distance_total']);
    final steps =
        _summaryValue(record, 'steps', <String>['steps', 'steps_total']);
    final rawId = record['id'];
    final id = takeChars(
        'hk:${rawId is String || rawId is num ? rawId : startMs}', 120);
    final name = record['name'];
    workouts[id] = <String, Object?>{
      'externalId': id,
      'date': manilaDateOfMs(startMs),
      'kind': inferActivityKind(
        name: name is String ? name : '',
        durationMinutes: minutes,
        distanceMeters: distance,
        steps: steps,
      ),
      'startAt': isoOfMs(startMs),
      'durationMinutes': minutes,
      'distanceMeters': distance,
      'steps': steps,
    };
  }
  return workouts.values.toList();
}

/// Type codes and summary data types only, never values.
String describeHuaweiActivityPayloadShape(Iterable<Object?> payloads) =>
    _countShapes(
      _activityRecords(payloads).map((record) {
        final types = _summaryOf(record)
            .rows('dataSummary')
            .map((e) => '${e['dataTypeName'] ?? '?'}')
            .toList()
          ..sort();
        final hasList = _summaryOf(record)['dataSummary'] is List;
        final name = record['name'];
        return 'type=${record['activityType']} '
            'name="${name is String ? takeChars(name, 30) : ''}" '
            'summary=[${hasList ? types.join(',') : 'none'}]';
      }),
      'no exercise records',
    );
