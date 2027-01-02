library;

import 'dart:convert';
import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Reader for the Huawei Health "Request your data" export. Files are fed in
/// one by one and only a small summary per day comes out (RA 10173).

const String huaweiSummaryFormat = 'chestlist-huawei-summary';
const int huaweiSummaryVersion = 1;
const int maxSummaryDays = 400;
const int maxSummaryActivities = 2000;

/// Health detail types worth reading: sleep, daily steps, resting heart, stress.
const List<int> huaweiWantedHealthTypes = <int>[9, 300002, 500024, 500026];

const Map<int, String> _sportKinds = <int, String>{
  257: 'walk', // outdoor walking
  142: 'walk', // walking machine
  282: 'hike',
  258: 'run', // outdoor running
  264: 'run', // indoor running
  280: 'run', // trail run
  259: 'cycle', // outdoor cycling
  265: 'cycle', // indoor cycling
};
const Map<String, String> _sleepStages = <String, String>{
  'PROFESSIONAL_SLEEP_DEEP': 'deep',
  'PROFESSIONAL_SLEEP_SHALLOW': 'light',
  'PROFESSIONAL_SLEEP_DREAM': 'rem',
  'PROFESSIONAL_SLEEP_WAKE': 'awake',
};
const int _sessionGapMs = 3600000;
const int _minMainSleepMinutes = 60;

/// A number, or text that holds one. Blank text is null.
num? looseNumber(Object? value) {
  if (value is num) return value.isFinite ? value : null;
  if (value is! String || value.trim().isEmpty) return null;
  final text = value.trim();
  final number = num.tryParse(text);
  return number != null && number.isFinite ? number : null;
}

/// An object, or the object inside a JSON string.
Json? embeddedObject(Object? value) {
  if (value is Map) return value.cast<String, Object?>();
  if (value is! String || !value.trim().startsWith('{')) return null;
  try {
    final parsed = jsonDecode(value);
    return parsed is Map ? parsed.cast<String, Object?>() : null;
  } on FormatException {
    return null;
  }
}

DateTime _at(num ms) =>
    DateTime.fromMillisecondsSinceEpoch(ms.toInt(), isUtc: true);

String manilaDateOfMs(num ms) => manilaDateOf(_at(ms));

String manilaClockOfMs(num ms) {
  final minute = manilaMinuteOfDay(_at(ms));
  return '${pad2(minute ~/ 60)}:${pad2(minute % 60)}';
}

String isoOfMs(num ms) => isoMillis(_at(ms));

/// The type of a Health detail file from its first characters, or null.
int? peekHealthDetailType(String fileText) {
  final head = takeChars(fileText, 20000);
  if (!head.contains('"samplePoints"')) return null;
  final match = RegExp(r'"type"\s*:\s*(\d+)').firstMatch(head);
  return match == null ? null : int.parse(match[1]!);
}

bool shouldParseHealthDetailFile(String fileText) {
  final type = peekHealthDetailType(fileText);
  return type == null || huaweiWantedHealthTypes.contains(type);
}

class _SleepSession {
  _SleepSession(this.startMs, this.endMs);

  final num startMs;
  num endMs;
  final Map<String, double> minutes = <String, double>{
    'deep': 0,
    'light': 0,
    'rem': 0,
    'awake': 0,
  };

  double get asleep => minutes['deep']! + minutes['light']! + minutes['rem']!;
}

class HuaweiExportAccumulator {
  final Map<String, int> _officialSteps = <String, int>{};
  final Map<String, num> _minuteSteps = <String, num>{};
  final Set<String> _seenMinutes = <String>{};
  final Map<String, List<num>> _restingHr = <String, List<num>>{};
  final Map<String, List<num>> _stress = <String, List<num>>{};
  final Map<String, ({num startMs, num endMs, String stage})> _sleep =
      <String, ({num startMs, num endMs, String stage})>{};
  final Map<String, Json> _activities = <String, Json>{};

  void addStepDelta(num startMs, num endMs, num steps) {
    if (steps <= 0 || steps > 200000) return;
    if (!_seenMinutes.add('cloud:$startMs:$endMs')) return;
    _addMinuteSteps(manilaDateOfMs(startMs), jsRound(steps));
  }

  /// [stage] is `deep`, `light`, `rem` or `awake`.
  void addSleepSegment(num startMs, num endMs, String stage) {
    if (endMs > startMs) {
      _sleep['$startMs:$stage'] =
          (startMs: startMs, endMs: endMs, stage: stage);
    }
  }

  void addRestingHr(num atMs, num bpm) {
    if (bpm >= 30 && bpm <= 220) {
      _restingHr.putIfAbsent(manilaDateOfMs(atMs), () => <num>[]).add(bpm);
    }
  }

  void addStress(num atMs, num score) {
    if (score >= 1 && score <= 100) {
      _stress.putIfAbsent(manilaDateOfMs(atMs), () => <num>[]).add(score);
    }
  }

  /// Records from one export file, as a list or a single record.
  void addRecords(Object? records) {
    for (final record
        in jsonRows(records is List ? records : <Object?>[records])) {
      if (record['samplePoints'] is List) {
        _addHealthDetail(record);
      } else if (record['sportDataUserData'] is List) {
        _addSportPerMinute(record);
      } else if (record['summaryData'] != null) {
        _addWorkout(record);
      }
    }
  }

  void _addMinuteSteps(String date, num steps) =>
      _minuteSteps.update(date, (n) => n + steps, ifAbsent: () => steps);

  void _addHealthDetail(Json record) {
    final type = looseNumber(record['type']);
    for (final point in record.rows('samplePoints')) {
      final startMs = looseNumber(point['startTime']);
      final endMs = looseNumber(point['endTime']);
      if (endMs == null) continue;
      num? value(String field) =>
          looseNumber(embeddedObject(point['value'])?[field]);

      final key = point['key'];
      if (type == 300002 || key == 'SPORT_GOAL_ACHIEVEMENT_DATA') {
        final steps = value('stepUserValue');
        if (steps == null || steps < 0 || steps > 200000) continue;
        // The goal record spans the whole Manila day; its end picks the date.
        final date = manilaDateOfMs(endMs);
        _officialSteps[date] =
            math.max(_officialSteps[date] ?? 0, jsRound(steps));
      } else if (_sleepStages[key] != null && startMs != null) {
        addSleepSegment(startMs, endMs, _sleepStages[key]!);
      } else if (key == 'RESTING_HEART_RATE') {
        final bpm = value('restBpm');
        if (bpm != null) addRestingHr(endMs, bpm);
      } else if (key == 'STRESS') {
        final score = value('stressScore');
        if (score != null) addStress(endMs, score);
      }
    }
  }

  void _addSportPerMinute(Json record) {
    final day = looseNumber(record['recordDay']);
    if (day == null ||
        day != day.truncate() ||
        day < 20180101 ||
        day > 21001231) {
      return;
    }
    final digits = '${day.toInt()}';
    final date =
        '${digits.substring(0, 4)}-${digits.substring(4, 6)}-${digits.substring(6)}';
    for (final minute in record.rows('sportDataUserData')) {
      final key =
          '${minute['deviceCode']}:${minute['startTime']}:${minute['sportType']}';
      if (!_seenMinutes.add(key)) continue;
      final steps = minute.rows('sportBasicInfos').fold<num>(
          0, (sum, i) => sum + math.max(0, looseNumber(i['steps']) ?? 0));
      if (steps > 0) _addMinuteSteps(date, steps);
    }
  }

  void _addWorkout(Json record) {
    final summary = embeddedObject(record['summaryData']);
    if (summary == null) return;
    final startMs =
        looseNumber(record['startTime']) ?? looseNumber(summary['startTime']);
    final totalMs = looseNumber(summary['totalTime']);
    if (startMs == null || totalMs == null || totalMs <= 0) return;
    int? positive(String key) {
      final value = looseNumber(summary[key]);
      return value != null && value > 0 ? jsRound(value) : null;
    }

    final id = takeChars(
        '${summary['sportId'] ?? record['recordId'] ?? startMs}', 120);
    _activities[id] = <String, Object?>{
      'externalId': id,
      'date': manilaDateOfMs(startMs),
      'kind':
          _sportKinds[looseNumber(summary['sportType'])?.toInt()] ?? 'other',
      'startAt': isoOfMs(startMs),
      'durationMinutes': math.max(1, jsRound(totalMs / 60000)),
      'distanceMeters': positive('totalDistance'),
      'steps': positive('totalSteps'),
    };
  }

  /// The longest sleep that ended on each date. Naps under an hour are left out.
  Map<String, _SleepSession> _sleepByDate() {
    final byDate = <String, _SleepSession>{};
    _SleepSession? current;
    void close() {
      final session = current;
      if (session == null || session.asleep < _minMainSleepMinutes) return;
      final date = manilaDateOfMs(session.endMs);
      if (session.asleep > (byDate[date]?.asleep ?? -1)) byDate[date] = session;
    }

    for (final part in stableSorted(
        _sleep.values, (a, b) => a.startMs.compareTo(b.startMs))) {
      var session = current;
      if (session == null || part.startMs - session.endMs > _sessionGapMs) {
        close();
        current = session = _SleepSession(part.startMs, part.endMs);
      }
      session.endMs = math.max(session.endMs, part.endMs);
      session.minutes.update(
        part.stage,
        (total) => total + (part.endMs - part.startMs) / 60000,
      );
    }
    close();
    return byDate;
  }

  Json finish() {
    int? average(List<num>? list) => list == null
        ? null
        : jsRound(list.fold<num>(0, (a, b) => a + b) / list.length);
    final sleepByDate = _sleepByDate();
    final days = <Json>[];
    for (final date in <String>{
      ..._officialSteps.keys,
      ..._minuteSteps.keys,
      ...sleepByDate.keys,
      ..._restingHr.keys,
      ..._stress.keys,
    }) {
      final steps = _officialSteps[date] ?? _minuteSteps[date];
      final sleep = sleepByDate[date];
      final heart = average(_restingHr[date]);
      final stress = average(_stress[date]);
      final day = <String, Object?>{
        'date': date,
        // An official zero from before the watch was worn says nothing.
        if (steps != null && (steps > 0 || _minuteSteps.containsKey(date)))
          'steps': steps,
        if (sleep != null) ...<String, Object?>{
          'sleepMinutes': jsRound(sleep.asleep),
          'deepMin': jsRound(sleep.minutes['deep']!),
          'lightMin': jsRound(sleep.minutes['light']!),
          'remMin': jsRound(sleep.minutes['rem']!),
          'awakeMin': jsRound(sleep.minutes['awake']!),
          'bedtime': manilaClockOfMs(sleep.startMs),
          'wakeTime': manilaClockOfMs(sleep.endMs),
        },
        if (heart != null) 'restingHr': heart,
        if (stress != null) 'stressScore': stress,
      };
      if (day.length > 1) days.add(day);
    }
    List<Json> newest(Iterable<Json> rows, String key, int limit) =>
        stableSorted(rows, (a, b) => b.text(key).compareTo(a.text(key)))
            .take(limit)
            .toList();
    final keptDays = newest(days, 'date', maxSummaryDays);
    final keptActivities =
        newest(_activities.values, 'startAt', maxSummaryActivities);
    final dates = <String>[
      for (final row in <Json>[...keptDays, ...keptActivities])
        row.text('date'),
    ]..sort();
    return <String, Object?>{
      'format': huaweiSummaryFormat,
      'version': huaweiSummaryVersion,
      'range': dates.isEmpty
          ? null
          : <String, Object?>{'from': dates.first, 'to': dates.last},
      'days': keptDays,
      'activities': keptActivities,
    };
  }
}

/// True for one of Huawei's raw record shapes, not a hand-made daily summary.
bool looksLikeRawHuaweiExport(Object? raw) {
  final first = raw is List ? raw.firstOrNull : raw;
  if (first is! Map) return false;
  if (first['sportDataUserData'] is List) return true;
  if (first['summaryData'] != null && first['startTime'] != null) return true;
  final points = first['samplePoints'];
  final point = points is List ? points.firstOrNull : null;
  return point is Map && point['key'] is String;
}
