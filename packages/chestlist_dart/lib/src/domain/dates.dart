library;

import 'js_compat.dart';

/// Asia/Manila (UTC+8, no DST) calendar dates and Monday-to-Sunday weeks (ADR-014).

const Duration manilaOffset = Duration(hours: 8);
final RegExp isoDatePattern = RegExp(r'^\d{4}-\d{2}-\d{2}$');

/// `YYYY-MM-DD` on the Manila calendar for the moment [at].
String manilaDateOf(DateTime at) =>
    formatCalendarDate(at.toUtc().add(manilaOffset));

/// UTC midnight of a `YYYY-MM-DD` date. Throws [FormatException] on other text.
DateTime parseCalendarDate(String date) {
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(date.trim());
  if (match == null) throw FormatException('Invalid YYYY-MM-DD date: $date');
  return DateTime.utc(
    int.parse(match[1]!),
    int.parse(match[2]!),
    int.parse(match[3]!),
  );
}

String formatCalendarDate(DateTime utc) =>
    '${utc.year}-${pad2(utc.month)}-${pad2(utc.day)}';

String addCalendarDays(String date, int days) {
  final start = parseCalendarDate(date);
  return formatCalendarDate(
    DateTime.utc(start.year, start.month, start.day + days),
  );
}

/// Whole calendar days from [from] to [to]; negative when [to] is earlier.
int diffCalendarDays(String from, String to) =>
    parseCalendarDate(to).difference(parseCalendarDate(from)).inDays;

typedef ManilaWeek = ({String weekStart, String weekEnd, bool isSunday});

/// The Monday-to-Sunday week that holds [date]. Sunday is the Reset Day.
ManilaWeek getManilaWeekBounds(String date) {
  final weekday = parseCalendarDate(date).weekday;
  final weekStart = addCalendarDays(date, 1 - weekday);
  return (
    weekStart: weekStart,
    weekEnd: addCalendarDays(weekStart, 6),
    isSunday: weekday == DateTime.sunday,
  );
}

/// Hour of day (0 to 23) in Manila.
int getManilaHour(DateTime at) => at.toUtc().add(manilaOffset).hour;

/// Minutes since midnight in Manila.
int manilaMinuteOfDay(DateTime at) {
  final local = at.toUtc().add(manilaOffset);
  return local.hour * 60 + local.minute;
}

/// 1 = Monday, 7 = Sunday.
int manilaDayNumber(String date) => parseCalendarDate(date).weekday;

const List<String> _weekdays = <String>[
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const List<String> monthNames = <String>[
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/// "Wednesday, December 16", or "Wed, Dec 16" when [short]. The year shows only
/// when it differs from [today]'s. Other text comes back unchanged.
String friendlyDate(String date, {required String today, bool short = false}) {
  if (!isoDatePattern.hasMatch(date)) return date;
  final day = parseCalendarDate(date);
  String name(String full) => short ? full.substring(0, 3) : full;
  final year =
      date.substring(0, 4) == today.substring(0, 4) ? '' : ', ${day.year}';
  return '${name(_weekdays[day.weekday - 1])}, '
      '${name(monthNames[day.month - 1])} ${day.day}$year';
}

/// `"09:00"` as "9:00 AM". Other text comes back unchanged.
String friendlyTime(String time) {
  final match = RegExp(r'^(\d{2}):(\d{2})').firstMatch(time);
  if (match == null) return time;
  final hour = int.parse(match[1]!);
  return '${hour % 12 == 0 ? 12 : hour % 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}';
}
