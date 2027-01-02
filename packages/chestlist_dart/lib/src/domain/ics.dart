library;

import 'dart:convert';
import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// One-off `.ics` timetable import (ADR-022). Reads events only: no scripts, no
/// links followed, 1 MB and 150 events at most.

const int maxIcsBytes = 1024 * 1024;
const int maxIcsPreviewEvents = 150;
const List<String> icsWeekdays = <String>[
  'SU',
  'MO',
  'TU',
  'WE',
  'TH',
  'FR',
  'SA'
];

/// Joins folded lines and drops blank ones.
List<String> unfoldIcsLines(String rawText) {
  final lines = <String>[];
  for (final line in rawText.replaceAll(RegExp(r'\r\n?'), '\n').split('\n')) {
    if (lines.isNotEmpty && (line.startsWith(' ') || line.startsWith('\t'))) {
      lines.last += line.substring(1);
    } else if (line.trim().isNotEmpty) {
      lines.add(line);
    }
  }
  return lines;
}

/// Undoes calendar text escapes and turns control characters into spaces.
String unescapeIcsText(String value) => collapseSpaces(
      value
          .replaceAll(RegExp(r'\\n', caseSensitive: false), ' ')
          .replaceAll(r'\,', ',')
          .replaceAll(r'\;', ';')
          .replaceAll(r'\\', r'\')
          .replaceAll(RegExp(r'[\x00-\x1f\x7f]'), ' '),
    );

/// Manila date and minute of an iCalendar time. All-day values start at 09:00.
({String date, int minuteOfDay, bool isAllDay})? parseIcsDateTime(
    String rawValue) {
  final match = RegExp(
    r'^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$',
    caseSensitive: false,
  ).firstMatch(rawValue.trim());
  if (match == null) return null;
  final date = '${match[1]}-${match[2]}-${match[3]}';
  if (match[4] == null) return (date: date, minuteOfDay: 540, isAllDay: true);

  final month = int.parse(match[2]!);
  final day = int.parse(match[3]!);
  final hour = int.parse(match[4]!);
  final minute = int.parse(match[5]!);
  if (month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59) {
    return null;
  }
  if (match[7] == null) {
    return (date: date, minuteOfDay: hour * 60 + minute, isAllDay: false);
  }
  final at = DateTime.utc(int.parse(match[1]!), month, day, hour, minute);
  return (
    date: manilaDateOf(at),
    minuteOfDay: manilaMinuteOfDay(at),
    isAllDay: false
  );
}

int _weekday(String date) => parseCalendarDate(date).weekday % 7;

/// Dates of a simple weekly repeat inside a 28-day window.
List<String> _expandWeekly(
    String baseDate, String? rule, String referenceDate) {
  if (rule == null) return <String>[baseDate];
  final parts = <String, String>{
    for (final pair in rule.toUpperCase().split(';').map((kv) => kv.split('=')))
      if (pair.length == 2) pair[0]: pair[1],
  };
  if (parts['FREQ'] != 'WEEKLY') return <String>[baseDate];

  final picked = (parts['BYDAY'] ?? '')
      .split(',')
      .map((code) => icsWeekdays.indexOf(code.replaceAll(RegExp('[^A-Z]'), '')))
      .where((day) => day >= 0)
      .toSet();
  final weekdays = picked.isEmpty ? <int>{_weekday(baseDate)} : picked;
  final count = jsNumber(parts['COUNT']);
  final maxCount = count.isNaN || count == 0 ? 12 : count.clamp(1, 20);
  final until = parseIcsDateTime(parts['UNTIL'] ?? '')?.date;
  final start = baseDate.compareTo(referenceDate) > 0
      ? baseDate
      : addCalendarDays(referenceDate, -3);

  final dates = <String>[];
  for (var offset = 0; offset <= 28 && dates.length < maxCount; offset++) {
    final date = addCalendarDays(start, offset);
    if (date.compareTo(baseDate) < 0) continue;
    if (until != null && date.compareTo(until) > 0) break;
    if (weekdays.contains(_weekday(date))) dates.add(date);
  }
  return dates.isEmpty ? <String>[baseDate] : dates;
}

/// Time block previews from `.ics` text. Throws [FormatException] over 1 MB.
Json parseIcsCalendar(String icsText, String referenceDate) {
  final size = utf8.encode(icsText).length;
  if (size == 0) {
    return <String, Object?>{
      'events': <Json>[],
      'skippedCount': 0,
      'truncated': false,
      'warnings': <String>['The uploaded .ics file is empty.'],
    };
  }
  if (size > maxIcsBytes) {
    throw const FormatException(
      'Calendar file is larger than 1 MB. Export a single term or month instead.',
    );
  }

  final lines = unfoldIcsLines(icsText);
  final warnings = <String>[
    if (!lines.any((l) => l.toUpperCase().startsWith('BEGIN:VCALENDAR')))
      'No standard VCALENDAR header found — checking for calendar events anyway.',
  ];
  final events = <Json>[];
  final seen = <String>{};
  var skipped = 0;
  var truncated = false;
  var index = 0;

  void addEvent(Map<String, String> event) {
    index++;
    final start = parseIcsDateTime(event['DTSTART'] ?? '');
    if (start == null) {
      skipped++;
      return;
    }
    final end = parseIcsDateTime(event['DTEND'] ?? '');
    final startMinute = math.min(1430, start.minuteOfDay);
    var endMinute = start.minuteOfDay + 60;
    if (!start.isAllDay && end != null) {
      final order = end.date.compareTo(start.date);
      if (order == 0 && end.minuteOfDay > start.minuteOfDay) {
        endMinute = end.minuteOfDay;
      } else if (order > 0) {
        endMinute = start.minuteOfDay + 90;
      }
    }
    endMinute = math.max(startMinute + 10, math.min(1440, endMinute));

    final title = takeChars(unescapeIcsText(event['SUMMARY'] ?? ''), 140);
    final rawUid = takeChars(unescapeIcsText(event['UID'] ?? ''), 120);
    final uid =
        rawUid.isEmpty ? 'ics-${start.date}-$startMinute-$index' : rawUid;
    final dates = _expandWeekly(start.date, event['RRULE'], referenceDate);
    for (final date in dates) {
      if (events.length >= maxIcsPreviewEvents) {
        truncated = true;
        return;
      }
      final eventUid = dates.length > 1 ? '$uid::$date' : uid;
      if (!seen.add('$date::$eventUid')) continue;
      events.add(<String, Object?>{
        'externalIcsUid': eventUid,
        'planDate': date,
        'title': title.isEmpty ? 'Imported class / event' : title,
        'startMinute': startMinute,
        'endMinute': endMinute,
        'isRecurring': dates.length > 1,
      });
    }
  }

  Map<String, String>? current;
  for (final line in lines) {
    final upper = line.toUpperCase();
    if (upper == 'BEGIN:VEVENT') {
      current = <String, String>{};
    } else if (upper == 'END:VEVENT') {
      if (current != null) addEvent(current);
      current = null;
    } else if (current != null) {
      final colon = line.indexOf(':');
      if (colon <= 0) continue;
      current[upper.substring(0, colon).split(';').first] =
          line.substring(colon + 1);
    }
  }
  if (truncated) {
    warnings.add(
      'Showing the first $maxIcsPreviewEvents timetable events so your calendar stays clean.',
    );
  }
  return <String, Object?>{
    'events': stableSorted(events, (a, b) {
      final byDate = a.text('planDate').compareTo(b.text('planDate'));
      return byDate != 0
          ? byDate
          : a.whole('startMinute') - b.whole('startMinute');
    }),
    'skippedCount': skipped,
    'truncated': truncated,
    'warnings': warnings,
  };
}
