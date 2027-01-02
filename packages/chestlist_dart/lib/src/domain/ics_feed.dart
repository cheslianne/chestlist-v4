library;

import 'dart:convert';
import 'dart:math' as math;

import 'package:timezone/data/latest_all.dart' as zone_data;
import 'package:timezone/timezone.dart' as zones;

import 'dates.dart';
import 'ics.dart';
import 'js_compat.dart';

/// Reader for a live iCalendar feed such as Google Calendar's secret address:
/// time zones, all-day and multi-day events, repeats, deleted and edited
/// occurrences. Returns Manila days inside the asked window.

const int maxFeedBytes = 10 * 1024 * 1024;
const int maxFeedEvents = 2000;
const int _maxIterationsPerSeries = 40000;
const int _maxSpanDays = 31;
const int _dayMs = 86400000;
const int _manilaMs = 8 * 3600000;

/// A repeat that never matches a real date (30 February) stops here instead of
/// searching for ever.
const int _maxSeriesYears = 500;

typedef _Wall = ({int y, int m, int d, int hh, int mm, int ss});
typedef _Time = ({int ms, bool allDay, _Wall local, String? zone, bool isUtc});
typedef _Day = ({int y, int m, int d});

class _Event {
  String uid = '';
  String summary = '';
  String location = '';
  String status = '';
  _Time? start;
  _Time? end;
  int? durationMs;
  String? rule;
  _Time? recurrenceId;
  final Set<int> excluded = <int>{};

  int get length {
    final from = start;
    if (from == null) return 0;
    final to = end;
    if (to != null && to.ms > from.ms) return to.ms - from.ms;
    final duration = durationMs;
    if (duration != null && duration > 0) return duration;
    return from.allDay ? _dayMs : 0;
  }
}

final Map<String, zones.Location?> _zoneCache = <String, zones.Location?>{};

zones.Location? _zone(String name) => _zoneCache.putIfAbsent(name, () {
      if (!zones.timeZoneDatabase.isInitialized) {
        zone_data.initializeTimeZones();
      }
      try {
        return zones.getLocation(name);
      } on zones.LocationNotFoundException {
        return null;
      }
    });

/// Offset from UTC at an instant. Unknown zones count as Manila.
int _offsetMs(String name, int atMs) {
  final location = _zone(name);
  if (location == null) return _manilaMs;
  return zones.TZDateTime.fromMillisecondsSinceEpoch(location, atMs)
      .timeZoneOffset
      .inMilliseconds;
}

int _utcMs(int y, int m, int d, [int hh = 0, int mm = 0, int ss = 0]) =>
    DateTime.utc(y, m, d, hh, mm, ss).millisecondsSinceEpoch;

int _wallToUtc(_Wall t, String zone) {
  final naive = _utcMs(t.y, t.m, t.d, t.hh, t.mm, t.ss);
  final first = naive - _offsetMs(zone, naive);
  return naive - _offsetMs(zone, first);
}

_Time? _parseTime(String raw, Map<String, String> params) {
  final value = raw.trim();
  final dateOnly = RegExp(r'^\d{8}$').hasMatch(value);
  if (dateOnly || params['VALUE'] == 'DATE') {
    final m = RegExp(r'^(\d{4})(\d{2})(\d{2})').firstMatch(value);
    if (m == null) return null;
    final (y, mo, d) = (int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!));
    return (
      ms: _utcMs(y, mo, d) - _manilaMs,
      allDay: true,
      local: (y: y, m: mo, d: d, hh: 0, mm: 0, ss: 0),
      zone: null,
      isUtc: false,
    );
  }
  final m = RegExp(
    r'^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$',
    caseSensitive: false,
  ).firstMatch(value);
  if (m == null) return null;
  final local = (
    y: int.parse(m[1]!),
    m: int.parse(m[2]!),
    d: int.parse(m[3]!),
    hh: int.parse(m[4]!),
    mm: int.parse(m[5]!),
    ss: int.parse(m[6] ?? '0'),
  );
  if (local.m < 1 ||
      local.m > 12 ||
      local.d < 1 ||
      local.d > 31 ||
      local.hh > 23 ||
      local.mm > 59) {
    return null;
  }
  final isUtc = m[7] != null;
  final zone = isUtc ? null : params['TZID'];
  return (
    ms: isUtc
        ? _utcMs(local.y, local.m, local.d, local.hh, local.mm, local.ss)
        : _wallToUtc(local, zone ?? 'Asia/Manila'),
    allDay: false,
    local: local,
    zone: zone,
    isUtc: isUtc,
  );
}

int? _parseDuration(String value) {
  final m = RegExp(
    r'^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$',
  ).firstMatch(value.trim());
  if (m == null) return null;
  int part(int group) => int.parse(m[group] ?? '0');
  final ms = (part(2) * 7 + part(3)) * _dayMs +
      part(4) * 3600000 +
      part(5) * 60000 +
      part(6) * 1000;
  return m[1] == '-' ? -ms : ms;
}

class _Rule {
  _Rule(Map<String, String> parts)
      : freq = parts['FREQ']!,
        interval = math.max(1, int.tryParse(parts['INTERVAL'] ?? '') ?? 1),
        byMonthDay = _numbers(parts['BYMONTHDAY']),
        byMonth = _numbers(parts['BYMONTH']) {
    final rawCount = int.tryParse(parts['COUNT'] ?? '');
    count = rawCount == null ? null : math.max(1, rawCount);
    final until = _parseTime(parts['UNTIL'] ?? '', const <String, String>{});
    // A date-only UNTIL includes that whole day.
    untilMs = until == null
        ? null
        : until.allDay
            ? until.ms + _dayMs - 1
            : until.ms;
    for (final code in (parts['BYDAY'] ?? '').split(',')) {
      final m = RegExp(r'^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$')
          .firstMatch(code.trim());
      if (m == null) continue;
      byDay.add((ord: int.parse(m[1] ?? '0'), wd: icsWeekdays.indexOf(m[2]!)));
    }
  }

  static _Rule? parse(String raw) {
    final parts = <String, String>{};
    for (final piece in raw.split(';')) {
      final eq = piece.indexOf('=');
      if (eq > 0) {
        parts[piece.substring(0, eq).toUpperCase()] =
            piece.substring(eq + 1).toUpperCase();
      }
    }
    return const <String>{'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'}
            .contains(parts['FREQ'])
        ? _Rule(parts)
        : null;
  }

  static List<int> _numbers(String? text) => (text ?? '')
      .split(',')
      .map((n) => int.tryParse(n.trim()))
      .nonNulls
      .where((n) => n != 0)
      .toList();

  final String freq;
  final int interval;
  final List<int> byMonthDay;
  final List<int> byMonth;
  final List<({int ord, int wd})> byDay = <({int ord, int wd})>[];
  late final int? count;
  late final int? untilMs;

  /// Days of a month matching BYDAY entries such as `2MO` or `-1FR`.
  Iterable<int> _daysByWeekday(int y, int m) sync* {
    for (final day in byDay) {
      final matches = <int>[
        for (var d = 1; d <= _daysInMonth(y, m); d++)
          if (_weekday(y, m, d) == day.wd) d,
      ];
      final at = day.ord > 0 ? day.ord - 1 : matches.length + day.ord;
      if (day.ord == 0) {
        yield* matches;
      } else if (at >= 0 && at < matches.length) {
        yield matches[at];
      }
    }
  }

  /// Dates of the series in order, from its start date.
  Iterable<_Day> occurrences(_Wall s) sync* {
    final first = DateTime.utc(s.y, s.m, s.d);
    bool started(int y, int m, int d) => !DateTime.utc(y, m, d).isBefore(first);
    final lastYear = s.y + _maxSeriesYears;

    if (freq == 'DAILY' || freq == 'WEEKLY') {
      final startOffset = (_weekday(s.y, s.m, s.d) + 6) % 7;
      final offsets = freq == 'DAILY'
          ? <int>[0]
          : ((byDay.isEmpty
                  ? <int>{startOffset}
                  : byDay.map((b) => (b.wd + 6) % 7).toSet())
              .toList()
            ..sort());
      final base = freq == 'DAILY' ? s.d : s.d - startOffset;
      final step = interval * (freq == 'DAILY' ? 1 : 7);
      for (var at = 0;; at += step) {
        for (final offset in offsets) {
          final day = DateTime.utc(s.y, s.m, base + at + offset);
          if (day.year > lastYear) return;
          if (!day.isBefore(first)) {
            yield (y: day.year, m: day.month, d: day.day);
          }
        }
      }
    }

    for (var i = 0;; i += interval) {
      final monthly = freq == 'MONTHLY';
      final y = monthly ? s.y + (s.m - 1 + i) ~/ 12 : s.y + i;
      if (y > lastYear) return;
      final months = monthly
          ? <int>[(s.m - 1 + i) % 12 + 1]
          : ((byMonth.isEmpty ? <int>[s.m] : <int>[...byMonth])..sort());
      for (final m in months) {
        if (m < 1 || m > 12) continue;
        final total = _daysInMonth(y, m);
        final Iterable<int> wanted;
        if (byDay.isNotEmpty) {
          wanted = _daysByWeekday(y, m);
        } else if (byMonthDay.isEmpty) {
          wanted = <int>[s.d];
        } else {
          wanted = (monthly ? byMonthDay : byMonthDay.take(1))
              .map((n) => n > 0 ? n : total + n + 1);
        }
        final days = wanted.where((d) => d >= 1 && d <= total).toSet().toList()
          ..sort();
        for (final d in days) {
          if (started(y, m, d)) yield (y: y, m: m, d: d);
        }
      }
    }
  }
}

int _daysInMonth(int y, int m) => DateTime.utc(y, m + 1, 0).day;
int _weekday(int y, int m, int d) => DateTime.utc(y, m, d).weekday % 7;

int _instantFor(_Time start, _Day date) {
  final t = start.local;
  if (start.allDay) return _utcMs(date.y, date.m, date.d) - _manilaMs;
  if (start.isUtc) return _utcMs(date.y, date.m, date.d, t.hh, t.mm, t.ss);
  return _wallToUtc(
    (y: date.y, m: date.m, d: date.d, hh: t.hh, mm: t.mm, ss: t.ss),
    start.zone ?? 'Asia/Manila',
  );
}

/// Splits one occurrence into Manila days inside [fromDate]..[toDate]. All-day
/// end times are exclusive.
List<Json> splitEventIntoDays({
  required String key,
  required String title,
  required String location,
  required int startMs,
  required int endMs,
  required bool allDay,
  required String fromDate,
  required String toDate,
  Json extra = const <String, Object?>{},
}) {
  final end = math.max(startMs, endMs);
  DateTime at(int ms) => DateTime.fromMillisecondsSinceEpoch(ms, isUtc: true);
  final first = at(startMs);
  // A timed event that ends at midnight ends on the previous day.
  final last = at(math.max(startMs, end - 1));
  final firstDate = manilaDateOf(first);
  final lastDate = manilaDateOf(last);
  final shownTitle = takeChars(title.trim(), 140);
  final shownPlace = takeChars(location.trim(), 140);

  final days = <Json>[];
  var date = firstDate;
  for (var i = 0; i < _maxSpanDays && date.compareTo(lastDate) <= 0; i++) {
    if (date.compareTo(fromDate) >= 0 && date.compareTo(toDate) <= 0) {
      final isFirst = date == firstDate;
      final isLast = date == lastDate;
      days.add(<String, Object?>{
        'id': takeChars('$key|$startMs|$date', 200),
        'title': shownTitle.isEmpty ? 'Busy' : shownTitle,
        'location': shownPlace.isEmpty ? null : shownPlace,
        'date': date,
        'allDay': allDay || (!isFirst && !isLast),
        'startMinute': allDay || !isFirst ? null : manilaMinuteOfDay(first),
        'endMinute': allDay || !isLast
            ? null
            : end == startMs
                ? manilaMinuteOfDay(first)
                : manilaMinuteOfDay(last) + 1,
        ...extra,
      });
    }
    date = addCalendarDays(date, 1);
  }
  return days;
}

/// By day, then all-day first, then start time, then title.
int compareCalendarEvents(Json a, Json b) {
  final byDate = a.text('date').compareTo(b.text('date'));
  if (byDate != 0) return byDate;
  final byStart = (a.numOrNull('startMinute') ?? -1)
      .compareTo(b.numOrNull('startMinute') ?? -1);
  return byStart != 0
      ? byStart
      : compareNames(a.text('title'), b.text('title'));
}

/// `{events, calendarName, truncated, stats}`. Throws [FormatException] when
/// the text is too large or not a calendar.
Json parseIcsFeed(String text,
    {required String fromDate, required String toDate}) {
  if (utf8.encode(text).length > maxFeedBytes) {
    throw const FormatException('Calendar feed is larger than 10 MB.');
  }
  final lines = unfoldIcsLines(text);
  if (!lines.any((l) => l.toUpperCase().startsWith('BEGIN:VCALENDAR'))) {
    throw const FormatException('That link did not return a calendar.');
  }
  final windowStart =
      parseCalendarDate(fromDate).millisecondsSinceEpoch - _manilaMs - _dayMs;
  final windowEnd =
      parseCalendarDate(toDate).millisecondsSinceEpoch - _manilaMs + 2 * _dayMs;

  String? calendarName;
  final masters = <_Event>[];
  final overrides = <String, List<_Event>>{};
  _Event? current;
  var depth = 0; // inside a nested part such as an alarm

  for (final line in lines) {
    final upper = line.toUpperCase();
    if (upper == 'BEGIN:VEVENT') {
      current = _Event();
      depth = 0;
      continue;
    }
    if (upper == 'END:VEVENT') {
      if (current?.start != null) {
        if (current!.recurrenceId != null) {
          overrides.putIfAbsent(current.uid, () => <_Event>[]).add(current);
        } else {
          masters.add(current);
        }
      }
      current = null;
      continue;
    }
    if (upper.startsWith('BEGIN:')) {
      if (current != null) depth++;
      continue;
    }
    if (upper.startsWith('END:')) {
      if (current != null && depth > 0) depth--;
      continue;
    }

    final colon = line.indexOf(':');
    if (colon <= 0) continue;
    final header = line.substring(0, colon).split(';');
    final name = header.first.toUpperCase();
    final value = line.substring(colon + 1);
    if (current == null) {
      if (name == 'X-WR-CALNAME') {
        final shown = takeChars(unescapeIcsText(value), 80);
        calendarName = shown.isEmpty ? null : shown;
      }
      continue;
    }
    if (depth > 0) continue;

    final params = <String, String>{
      for (final param in header.skip(1))
        if (param.indexOf('=') > 0)
          param.substring(0, param.indexOf('=')).toUpperCase(): param
              .substring(param.indexOf('=') + 1)
              .replaceAll(RegExp(r'^"|"$'), ''),
    };
    switch (name) {
      case 'UID':
        current.uid = value.trim();
      case 'SUMMARY':
        current.summary = value;
      case 'LOCATION':
        current.location = value;
      case 'STATUS':
        current.status = value.trim().toUpperCase();
      case 'DTSTART':
        current.start = _parseTime(value, params);
      case 'DTEND':
        current.end = _parseTime(value, params);
      case 'DURATION':
        current.durationMs = _parseDuration(value);
      case 'RRULE':
        current.rule = value;
      case 'RECURRENCE-ID':
        current.recurrenceId = _parseTime(value, params);
      case 'EXDATE':
        current.excluded.addAll(
          value.split(',').map((part) => _parseTime(part, params)?.ms).nonNulls,
        );
    }
  }

  final events = <Json>[];
  var truncated = false;
  void push(_Event event, int startMs) {
    final length = event.length;
    if (event.status == 'CANCELLED' ||
        startMs + length < windowStart ||
        startMs > windowEnd) {
      return;
    }
    final days = splitEventIntoDays(
      key: event.uid,
      title: unescapeIcsText(event.summary),
      location: unescapeIcsText(event.location),
      startMs: startMs,
      endMs: startMs + length,
      allDay: event.start!.allDay,
      fromDate: fromDate,
      toDate: toDate,
    );
    final room = maxFeedEvents - events.length;
    if (days.length > room) truncated = true;
    events.addAll(days.take(room));
  }

  for (final master in masters) {
    final start = master.start!;
    final replaced = <int, _Event>{
      for (final edit in overrides[master.uid] ?? const <_Event>[])
        edit.recurrenceId!.ms: edit,
    };
    final rule = master.rule == null ? null : _Rule.parse(master.rule!);
    if (rule == null) {
      push(replaced[start.ms] ?? master, start.ms);
      continue;
    }
    final until = rule.untilMs;
    var produced = 0;
    for (final date in rule.occurrences(start.local)) {
      if (produced >= (rule.count ?? _maxIterationsPerSeries)) break;
      // Within a day of the real instant: skips far dates without zone math.
      final approx = _utcMs(date.y, date.m, date.d) - _manilaMs;
      if (until != null && approx - 2 * _dayMs > until) break;
      produced++; // COUNT includes occurrences removed by EXDATE (RFC 5545)
      if (approx - 2 * _dayMs > windowEnd) break;
      if (approx + master.length + 2 * _dayMs < windowStart) continue;

      final at = _instantFor(start, date);
      if (until != null && at > until) break;
      if (master.excluded.contains(at)) continue;
      final edit = replaced.remove(at);
      push(edit ?? master, edit?.start!.ms ?? at);
    }
    // Edits that moved an occurrence outside the generated dates still count.
    for (final edit in replaced.values) {
      push(edit, edit.start!.ms);
    }
  }

  final masterUids = masters.map((m) => m.uid).toSet();
  overrides.forEach((uid, edits) {
    if (masterUids.contains(uid)) return;
    for (final edit in edits) {
      push(edit, edit.start!.ms);
    }
  });

  final edited = overrides.values.fold(0, (sum, list) => sum + list.length);
  return <String, Object?>{
    'events': stableSorted(events, compareCalendarEvents),
    'calendarName': calendarName,
    'truncated': truncated,
    'stats': <String, Object?>{
      'vevents': masters.length + edited,
      'repeating': masters.where((m) => m.rule?.isNotEmpty ?? false).length,
      'overrides': edited,
    },
  };
}
