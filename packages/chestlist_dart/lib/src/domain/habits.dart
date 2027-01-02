library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Habits, the 5-stage Habit Tree, streaks and monthly and yearly progress
/// (R-40 to R-42, ADR-041).

const int maxActiveDailyHabits = 15;
const int maxActiveMonthlyHabits = 16;
const int maxActiveYearlyHabits = 15;

int _percent(int done, int possible) =>
    possible == 0 ? 0 : jsRound(done / possible * 100);

/// Seed, Sprout, Sapling, Budding or Full Bloom (R-40).
Json getHabitTreeStage(num percentage) {
  final pct = percentage.isFinite ? jsRound(percentage).clamp(0, 100) : 0;
  final (stage, name, caption) = switch (pct) {
    0 => (1, 'Seed', 'A quiet seed waiting for your first tiny tick today.'),
    <= 39 => (2, 'Sprout', 'Fresh green shoots — you started showing up.'),
    <= 69 => (3, 'Sapling', 'Growing tall and steady — halfway to bloom!'),
    <= 99 => (4, 'Budding', 'Buds are opening — almost a full bloom day.'),
    _ => (5, 'Full Bloom', '100% full bloom — every habit ticked today!'),
  };
  return <String, Object?>{
    'stage': stage,
    'name': name,
    'caption': caption,
    'percentage': pct,
  };
}

/// Day streaks, and how many Monday-to-Sunday weeks in a row met the goal (R-41).
({int currentStreak, int bestStreak, int goalWeeksStreak}) computeHabitStreaks(
  Iterable<String> completedDates,
  num weeklyGoalCount,
  String referenceDate,
) {
  final dates = completedDates.toSet().toList()..sort();
  if (dates.isEmpty) {
    return (currentStreak: 0, bestStreak: 0, goalWeeksStreak: 0);
  }
  final done = dates.toSet();

  var best = 1;
  var run = 1;
  for (var i = 1; i < dates.length; i++) {
    run = addCalendarDays(dates[i - 1], 1) == dates[i] ? run + 1 : 1;
    best = math.max(best, run);
  }

  var current = 0;
  var cursor = done.contains(referenceDate)
      ? referenceDate
      : addCalendarDays(referenceDate, -1);
  while (done.contains(cursor)) {
    current++;
    cursor = addCalendarDays(cursor, -1);
  }

  final goal = jsRound(weeklyGoalCount == 0 ? 5 : weeklyGoalCount).clamp(1, 7);
  final perWeek = <String, int>{};
  for (final date in dates) {
    perWeek.update(getManilaWeekBounds(date).weekStart, (n) => n + 1,
        ifAbsent: () => 1);
  }
  var week = getManilaWeekBounds(referenceDate).weekStart;
  if ((perWeek[week] ?? 0) < goal) week = addCalendarDays(week, -7);
  var goalWeeks = 0;
  while ((perWeek[week] ?? 0) >= goal) {
    goalWeeks++;
    week = addCalendarDays(week, -7);
  }
  return (currentStreak: current, bestStreak: best, goalWeeksStreak: goalWeeks);
}

/// 0 = Sunday, 6 = Saturday.
int weekdayOf(String date) => parseCalendarDate(date).weekday % 7;

/// Unique sorted days 0 to 6; null when none or all seven are picked.
List<int>? normalizeDaysOfWeek(Object? value) {
  if (value is! List) return null;
  final days = value
      .whereType<num>()
      .where((d) => d == d.truncate() && d >= 0 && d <= 6)
      .map((d) => d.toInt())
      .toSet()
      .toList()
    ..sort();
  return days.isEmpty || days.length == 7 ? null : days;
}

bool isHabitDueOn(Json habit, String date) {
  final days = habit['daysOfWeek'];
  return days is! List || days.isEmpty || days.contains(weekdayOf(date));
}

/// "Every day", "Sundays", "Mon, Wed and Fri", "Weekdays", "Weekends".
String describeHabitDays(Object? daysOfWeek) {
  const long = <String>[
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  final days = normalizeDaysOfWeek(daysOfWeek);
  if (days == null) return 'Every day';
  if (days.join(',') == '1,2,3,4,5') return 'Weekdays';
  if (days.join(',') == '0,6') return 'Weekends';
  if (days.length == 1) return '${long[days[0]]}s';
  final names = days.map((d) => long[d].substring(0, 3)).toList();
  return '${names.take(names.length - 1).join(', ')} and ${names.last}';
}

/// Streaks over due days only; other days are skipped, not missed.
({int currentStreak, int bestStreak}) computeScheduledStreaks(
  Iterable<String> completedDates,
  List<int> daysOfWeek,
  String referenceDate,
) {
  final done = completedDates.toSet();
  if (done.isEmpty) return (currentStreak: 0, bestStreak: 0);
  final sorted = done.toList()..sort();
  bool due(String date) => daysOfWeek.contains(weekdayOf(date));

  var best = 0;
  var run = 0;
  final last =
      referenceDate.compareTo(sorted.last) > 0 ? referenceDate : sorted.last;
  for (var day = sorted.first;
      day.compareTo(last) <= 0;
      day = addCalendarDays(day, 1)) {
    if (!due(day)) continue;
    if (done.contains(day)) {
      run++;
      best = math.max(best, run);
    } else if (day.compareTo(referenceDate) < 0) {
      run = 0;
    }
  }

  // Walk back over due days; today may still be open.
  var current = 0;
  var cursor = referenceDate;
  for (var i = 0; i < 4000; i++) {
    if (due(cursor)) {
      if (done.contains(cursor)) {
        current++;
      } else if (cursor != referenceDate) {
        break;
      }
    }
    cursor = addCalendarDays(cursor, -1);
    if (cursor.compareTo(sorted.first) < 0) break;
  }
  return (currentStreak: current, bestStreak: math.max(best, current));
}

int getDaysInMonth(int year, int month) => DateTime.utc(year, month + 1, 0).day;

Json _habitRow(
  Json habit,
  Map<String, Json> logs,
  String monthPrefix,
  int daysInMonth,
  String today,
) {
  final picked = normalizeDaysOfWeek(habit['daysOfWeek']);
  var due = 0;
  var done = 0;
  var minutes = 0;
  for (var day = 1; day <= daysInMonth; day++) {
    final date = '$monthPrefix-${pad2(day)}';
    if (isHabitDueOn(habit, date)) due++;
    final log = logs[date];
    if (log != null) {
      done++;
      minutes += log.whole('durationMinutes');
    }
  }
  final weeklyGoal = habit.whole('weeklyGoalCount');
  final goalDays = picked != null
      ? math.max(1, due)
      : jsRound(weeklyGoal / 7 * daysInMonth).clamp(1, daysInMonth);
  final int current;
  final int best;
  if (picked != null) {
    final streaks = computeScheduledStreaks(logs.keys, picked, today);
    (current, best) = (streaks.currentStreak, streaks.bestStreak);
  } else {
    final streaks = computeHabitStreaks(logs.keys, weeklyGoal, today);
    (current, best) = (streaks.currentStreak, streaks.bestStreak);
  }
  return <String, Object?>{
    'habitId': habit['id'],
    'title': habit['title'],
    'color': habit['color'],
    'lifeArea': habit['lifeArea'],
    'weeklyGoalCount': weeklyGoal,
    'goalDays': goalDays,
    'doneDays': done,
    'misses': math.max(0, goalDays - done),
    'percentage': math.min(100, _percent(done, goalDays)),
    'currentStreak': current,
    'bestStreak': best,
    'totalMinutes': minutes,
    'todayMinutes': logs[today]?.whole('durationMinutes') ?? 0,
  };
}

Json computeMonthlyHabitAnalytics({
  required Iterable<Json> habits,
  required Iterable<Json> logs,
  required int year,
  required int month,
  required String todayStr,
}) {
  final daysInMonth = getDaysInMonth(year, month);
  final prefix = '$year-${pad2(month)}';
  final active = habits
      .where((h) => h['cadence'] == 'daily' && !h.flag('isArchived'))
      .toList();
  final byHabit = <Object?, Map<String, Json>>{};
  for (final log in logs) {
    if (!log.flag('completed')) continue;
    byHabit.putIfAbsent(
        log['habitId'], () => <String, Json>{})[log.text('logDate')] = log;
  }
  List<Json> dueOn(String date) =>
      active.where((h) => isHabitDueOn(h, date)).toList();
  int doneOn(List<Json> due, String date) =>
      due.where((h) => byHabit[h['id']]?.containsKey(date) ?? false).length;

  final perHabit = <Json>[
    for (final habit in active)
      _habitRow(habit, byHabit[habit['id']] ?? const <String, Json>{}, prefix,
          daysInMonth, todayStr),
  ];
  final topHabits = stableSorted(perHabit, (a, b) {
    final byDone = b.whole('doneDays') - a.whole('doneDays');
    return byDone != 0 ? byDone : b.whole('percentage') - a.whole('percentage');
  }).take(5).toList();

  final forest = <Json>[];
  var daysTracked = 0;
  String? bestDayDate;
  var bestDayPct = 0;
  var totalDone = 0;
  var possible = 0;
  for (var day = 1; day <= daysInMonth; day++) {
    final date = '$prefix-${pad2(day)}';
    final due = dueOn(date);
    final done = doneOn(due, date);
    final pct = _percent(done, due.length);
    totalDone += done;
    possible += due.length;
    if (done > 0) {
      daysTracked++;
      if (pct >= bestDayPct) {
        bestDayPct = pct;
        bestDayDate = date;
      }
    }
    forest.add(<String, Object?>{
      'date': date,
      'dayNum': day,
      'weekIndex': math.min(5, (day - 1) ~/ 7 + 1),
      'doneCount': done,
      'totalHabits': due.length,
      'percentage': pct,
      'treeStage': getHabitTreeStage(pct)['stage'],
    });
  }

  final bars = <Json>[];
  int? bestWeek;
  var bestWeekPct = 0;
  for (var week = 1; (week - 1) * 7 + 1 <= daysInMonth; week++) {
    final startDay = (week - 1) * 7 + 1;
    final endDay = math.min(daysInMonth, week * 7);
    final slice = forest.sublist(startDay - 1, endDay);
    final done = slice.fold(0, (sum, d) => sum + d.whole('doneCount'));
    final total = slice.fold(0, (sum, d) => sum + d.whole('totalHabits'));
    final pct = _percent(done, total);
    if (done > 0 && pct >= bestWeekPct) {
      bestWeekPct = pct;
      bestWeek = week;
    }
    bars.add(<String, Object?>{
      'weekIndex': week,
      'label': 'Week $week',
      'startDay': startDay,
      'endDay': endDay,
      'doneCount': done,
      'possibleCount': total,
      'percentage': pct,
    });
  }
  for (final bar in bars) {
    bar['isBestWeek'] = bar['weekIndex'] == bestWeek;
  }

  final dueToday = dueOn(todayStr);
  final todayPct = _percent(doneOn(dueToday, todayStr), dueToday.length);
  var last7Done = 0;
  var last7Possible = 0;
  for (var back = 0; back < 7; back++) {
    final date = addCalendarDays(todayStr, -back);
    final due = dueOn(date);
    last7Possible += due.length;
    last7Done += doneOn(due, date);
  }
  final last7Pct = _percent(last7Done, last7Possible);
  final monthPct = _percent(totalDone, possible);
  final top = topHabits.firstOrNull;

  return <String, Object?>{
    'year': year,
    'month': month,
    'daysInMonth': daysInMonth,
    'todayTree': getHabitTreeStage(todayPct),
    'monthTree': getHabitTreeStage(monthPct),
    'momentumRings': <String, Object?>{
      'todayPct': todayPct,
      'last7DaysPct': last7Pct,
      'monthPct': monthPct,
      'momentumPct':
          jsRound(todayPct * 0.35 + last7Pct * 0.4 + monthPct * 0.25),
      'totalDone': totalDone,
      'totalRemaining': possible - totalDone,
    },
    'perHabit': perHabit,
    'topHabits': topHabits,
    'dailyForest': forest,
    'weeklyBars': bars,
    'bestWeekIndex': bestWeek,
    'summary': <String, Object?>{
      'daysTracked': daysTracked,
      'bestDayDate': bestDayDate,
      'bestDayPct': bestDayPct,
      'bestHabitTitle':
          top != null && top.whole('doneDays') > 0 ? top['title'] : null,
      'consistencyPct': _percent(daysTracked, daysInMonth),
    },
  };
}

int? _averageSleep(Iterable<Json> logs) {
  final minutes = logs
      .map((e) => e.numOrNull('sleepMinutes'))
      .nonNulls
      .where((m) => m > 0)
      .toList();
  return minutes.isEmpty
      ? null
      : jsRound(minutes.fold<num>(0, (a, b) => a + b) / minutes.length);
}

/// Twelve monthly trees with sleep and mood (R-42).
Json computeYearlyHabitDashboard({
  required List<Json> habits,
  required List<Json> logs,
  required List<Json> energyLogs,
  required int year,
  required String todayStr,
}) {
  final months = <Json>[];
  var ticked = 0;
  var perfectDays = 0;
  var tracked = 0;
  var bestStreak = 0;
  String? bestMonth;
  var bestMonthPct = 0;
  final hasDaily =
      habits.any((h) => h['cadence'] == 'daily' && !h.flag('isArchived'));

  for (var month = 1; month <= 12; month++) {
    final stats = computeMonthlyHabitAnalytics(
      habits: habits,
      logs: logs,
      year: year,
      month: month,
      todayStr: todayStr,
    );
    final rings = stats['momentumRings']! as Json;
    final done = rings.whole('totalDone');
    final pct = rings.whole('monthPct');
    final label = monthNames[month - 1].substring(0, 3);
    ticked += done;
    tracked += (stats['summary']! as Json).whole('daysTracked');
    perfectDays += stats
        .rows('dailyForest')
        .where((d) => d.whole('totalHabits') > 0 && d['percentage'] == 100)
        .length;
    for (final habit in stats.rows('perHabit')) {
      bestStreak = math.max(bestStreak, habit.whole('bestStreak'));
    }
    if (done > 0 && pct >= bestMonthPct) {
      bestMonthPct = pct;
      bestMonth = label;
    }

    final energy = energyLogs
        .where((e) => e.text('logDate').startsWith('$year-${pad2(month)}'))
        .toList();
    final moods = <String, int>{};
    for (final mood in energy.map((e) => e.filled('mood')).nonNulls) {
      moods.update(mood, (n) => n + 1, ifAbsent: () => 1);
    }
    months.add(<String, Object?>{
      'month': month,
      'label': label,
      'doneCount': done,
      'leftCount': hasDaily ? rings['totalRemaining'] : 0,
      'percentage': pct,
      'treeStage': getHabitTreeStage(pct)['stage'],
      'topMood': stableSorted(moods.entries, (a, b) => b.value - a.value)
          .firstOrNull
          ?.key,
      'avgSleepMinutes': _averageSleep(energy),
    });
  }
  return <String, Object?>{
    'year': year,
    'months': months,
    'yearInNumbers': <String, Object?>{
      'habitsTicked': ticked,
      'perfectDaysCount': perfectDays,
      'bestMonthLabel': bestMonth,
      'bestMonthPct': bestMonthPct,
      'bestStreak': bestStreak,
      'avgSleepMinutes': _averageSleep(
        energyLogs.where((e) => e.text('logDate').startsWith('$year-')),
      ),
      'daysTracked': tracked,
    },
  };
}
