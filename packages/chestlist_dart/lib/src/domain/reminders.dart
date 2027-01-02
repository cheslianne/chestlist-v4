library;

import 'dates.dart';
import 'js_compat.dart';

/// Which notifications are due right now (ADR-039). Each has a key, so it is
/// sent once.

const Json defaultReminderSettings = <String, Object?>{
  'checkins': true,
  'morningTime': '08:00',
  'nightTime': '21:00',
  'water': true,
  'waterEveryHours': 2,
  'waterFrom': '09:00',
  'waterTo': '19:00',
  'bills': true,
  'billDaysBefore': <int>[3],
  'sunday': true,
  'sundayTime': '19:00',
};

final RegExp _timePattern = RegExp(r'^([01]\d|2[0-3]):([0-5]\d)$');

int? minutesOf(String time) {
  final match = _timePattern.firstMatch(time);
  return match == null
      ? null
      : int.parse(match[1]!) * 60 + int.parse(match[2]!);
}

/// Fills gaps and drops invalid values, so older or partial saves always work.
Json normalizeReminderSettings(Object? raw) {
  final saved =
      raw is Map ? raw.cast<String, Object?>() : const <String, Object?>{};
  Object? pick(String key) {
    final value = saved[key];
    final fallback = defaultReminderSettings[key];
    final valid = fallback is bool
        ? value is bool
        : value is String && _timePattern.hasMatch(value);
    return valid ? value : fallback;
  }

  final every = jsNumber(saved['waterEveryHours']);
  final rawDays = saved['billDaysBefore'];
  final days = rawDays is List
      ? rawDays
          .map(jsNumber)
          .where((n) => n.isFinite && n == n.truncate() && n >= 0 && n <= 14)
          .map((n) => n.toInt())
          .toSet()
          .toList()
      : <int>[3];
  return <String, Object?>{
    for (final key in defaultReminderSettings.keys)
      key: switch (key) {
        'waterEveryHours' =>
          const <double>[1, 2, 3, 4].contains(every) ? every.toInt() : 2,
        'billDaysBefore' => days..sort((a, b) => b - a),
        _ => pick(key),
      },
  };
}

const int _lateWindow = 120;
const int _waterWindow = 60;

bool _inWindow(int now, int? at, int window) =>
    at != null && now >= at && now < at + window;

String formatPeso(int centavos) {
  final rest = centavos.abs() % 100;
  final pesos = groupThousands(centavos.abs() ~/ 100);
  return '₱${centavos < 0 ? '-' : ''}$pesos${rest == 0 ? '' : '.${pad2(rest)}'}';
}

/// Reminder times between `waterFrom` and `waterTo`.
List<int> waterSlots(Json settings) {
  final from = minutesOf(settings.text('waterFrom'));
  final to = minutesOf(settings.text('waterTo'));
  final step = settings.whole('waterEveryHours') * 60;
  if (from == null || to == null || step <= 0) return const <int>[];
  return <int>[for (var at = from; at <= to; at += step) at];
}

/// Reminders to send now. [context] holds `date`, `minutesNow`, `weekday`
/// (0 = Sunday), `morningDone`, `nightDone`, `waterCups`, `waterGoal`, `debts`
/// and `week`.
List<Json> dueReminders(Json settings, Json context, Set<String> alreadySent) {
  final due = <Json>[];
  void add(String key, String title, String body, String open, String tag) {
    if (alreadySent.contains(key)) return;
    due.add(<String, Object?>{
      'key': key,
      'title': title,
      'body': body,
      'url': '/?open=$open',
      'tag': tag,
    });
  }

  final date = context.text('date');
  final now = context.whole('minutesNow');

  if (settings.flag('checkins')) {
    if (!context.flag('morningDone') &&
        _inWindow(now, minutesOf(settings.text('morningTime')), _lateWindow)) {
      add(
        'checkin-morning:$date',
        'Good morning ☀️',
        "Your morning check-in takes a minute: sleep, energy and today's Top 3.",
        'checkin',
        'checkin',
      );
    }
    // Night reminders stop at midnight.
    if (!context.flag('nightDone') &&
        _inWindow(now, minutesOf(settings.text('nightTime')), _lateWindow)) {
      add(
        'checkin-night:$date',
        'Time for your night check-in',
        'How did today feel? Log your moods and one good thing for +5 ★.',
        'checkin',
        'checkin',
      );
    }
  }

  final goal = context.whole('waterGoal');
  if (settings.flag('water') && goal > 0) {
    final cups = context.whole('waterCups');
    final slots = waterSlots(settings);
    for (final (index, slot) in slots.indexed) {
      // On track means at least the share of the goal due by this reminder.
      if (!_inWindow(now, slot, _waterWindow) ||
          cups >= goal * (index + 1) ~/ slots.length) {
        continue;
      }
      add(
        'water:$date:${pad2(slot ~/ 60)}',
        'Water break 💧',
        "You're at $cups of $goal glasses. One now keeps you on track.",
        'water',
        'water',
      );
    }
  }

  if (settings.flag('bills') && now >= 9 * 60 && now < 21 * 60) {
    final daysBefore = settings['billDaysBefore'];
    for (final debt in context.rows('debts')) {
      final dueDate = debt.text('dueDate');
      final remaining = debt.whole('remainingCentavos');
      if (remaining <= 0 || !isoDatePattern.hasMatch(dueDate)) continue;
      final left = diffCalendarDays(date, dueDate);
      if (daysBefore is! List || !daysBefore.contains(left)) continue;
      add(
        'bill:${debt['id']}:$dueDate:$left',
        left == 0
            ? '${debt['title']} is due today'
            : '${debt['title']} is due in $left day${left == 1 ? '' : 's'}',
        '${formatPeso(remaining)} left to pay · due '
            '${monthNames[parseCalendarDate(dueDate).month - 1].substring(0, 3)} '
            '${parseCalendarDate(dueDate).day}.',
        'debts',
        'bill-${debt['id']}',
      );
    }
  }

  if (settings.flag('sunday') &&
      context['weekday'] == 0 &&
      _inWindow(now, minutesOf(settings.text('sundayTime')), _lateWindow)) {
    final week =
        (context['week'] as Map<String, Object?>?) ?? const <String, Object?>{};
    final spent = formatPeso(week.whole('spentCentavos'));
    final budget = week.whole('budgetCentavos');
    final steps = week.numOrNull('steps')?.toInt();
    final parts = <String>[
      budget == 0 ? 'Spent $spent' : 'Spent $spent of ${formatPeso(budget)}',
      '${week.whole('checkinStreak')}-day check-in streak',
      if (steps != null) '${groupThousands(steps)} steps',
    ];
    add(
      'sunday:$date',
      'Your week in Chestlist',
      '${parts.join(' · ')}. Ready for Sunday Reset?',
      'sunday-reset',
      'sunday',
    );
  }
  return due;
}
