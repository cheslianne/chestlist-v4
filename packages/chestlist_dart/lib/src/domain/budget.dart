library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Weekly budget pace, category limits and monthly comparison
/// (ADR-003, ADR-088, R-6 to R-11). Integer centavos only.

const int categoryWarningThresholdPercent = 80;
const int categoryOverThresholdPercent = 100;
const int maxWeeklyAllowanceCentavos = 10000000000;

int sanitizeWeeklyAllowanceCentavos(num amountCentavos) =>
    !amountCentavos.isFinite || amountCentavos <= 0
        ? 0
        : math.min(maxWeeklyAllowanceCentavos, jsRound(amountCentavos));

Json computeCategoryLimitUsage(int spentCentavos, int limitCentavos) {
  final spent = math.max(0, spentCentavos);
  if (limitCentavos <= 0) {
    return <String, Object?>{
      'percent': 0,
      'status': 'none',
      'badgeLabel': null
    };
  }
  final percent = jsRound(spent / limitCentavos * 100);
  final (status, badge) = percent >= categoryOverThresholdPercent
      ? ('over', 'Lampas na')
      : percent >= categoryWarningThresholdPercent
          ? ('near', 'Malapit na')
          : ('normal', null);
  return <String, Object?>{
    'percent': percent,
    'status': status,
    'badgeLabel': badge
  };
}

bool isCategoryNearOrOverLimit(int spentCentavos, int limitCentavos) =>
    const <String>{'near', 'over'}.contains(
        computeCategoryLimitUsage(spentCentavos, limitCentavos)['status']);

Json computeWeeklyBudgetSummary(int weeklyBudgetCentavos, int spentCentavos) {
  final budget = math.max(0, weeklyBudgetCentavos);
  final spent = math.max(0, spentCentavos);
  return <String, Object?>{
    'weeklyBudgetCentavos': budget,
    'spentCentavos': spent,
    'leftCentavos': budget - spent,
    'percentUsed': budget > 0 ? jsRound(spent / budget * 100) : 0,
    'isOverBudget': spent > budget,
  };
}

/// Expenses (`date`, `amountCentavos`) in the Monday-to-Sunday week holding [day].
List<Json> expensesInWeek(Iterable<Json> expenses, String day) {
  final week = getManilaWeekBounds(day);
  return expenses.where((e) {
    final date = e.text('date');
    return date.compareTo(week.weekStart) >= 0 &&
        date.compareTo(week.weekEnd) <= 0;
  }).toList();
}

/// Totals for every week with expenses except the current one, newest first.
List<Json> summarizeOtherWeeks(Iterable<Json> expenses, String today) {
  final current = getManilaWeekBounds(today).weekStart;
  final weeks = <String, Json>{};
  for (final expense in expenses) {
    final bounds = getManilaWeekBounds(expense.text('date'));
    if (bounds.weekStart == current) continue;
    final week = weeks.putIfAbsent(
      bounds.weekStart,
      () => <String, Object?>{
        'weekStart': bounds.weekStart,
        'weekEnd': bounds.weekEnd,
        'spentCentavos': 0,
        'count': 0,
      },
    );
    week['spentCentavos'] =
        week.whole('spentCentavos') + expense.whole('amountCentavos');
    week['count'] = week.whole('count') + 1;
  }
  return stableSorted(
    weeks.values,
    (a, b) => b.text('weekStart').compareTo(a.text('weekStart')),
  );
}

/// [month] and the result are `YYYY-MM`.
String shiftMonthKey(String month, int by) {
  final parts = month.split('-').map(int.parse).toList();
  final index = parts[0] * 12 + (parts[1] - 1) + by;
  return '${index ~/ 12}-${pad2(index % 12 + 1)}';
}

/// One calendar month against the month before it (ADR-088). A running month is
/// compared day for day.
Json compareMonthSpending(Iterable<Json> all, String month, String today) {
  final throughDay =
      month == today.substring(0, 7) ? int.parse(today.substring(8, 10)) : null;
  final previousMonth = shiftMonthKey(month, -1);
  List<Json> pick(String key, int? lastDay) => all.where((e) {
        final date = e.text('date');
        return date.startsWith(key) &&
            (lastDay == null || int.parse(date.substring(8, 10)) <= lastDay);
      }).toList();
  int sum(List<Json> list) =>
      list.fold(0, (total, e) => total + e.whole('amountCentavos'));
  final expenses = pick(month, throughDay);
  final previousExpenses = pick(previousMonth, throughDay);
  return <String, Object?>{
    'expenses': expenses,
    'spentCentavos': sum(expenses),
    'previousMonth': previousMonth,
    'previousExpenses': previousExpenses,
    'previousSpentCentavos': sum(previousExpenses),
    'previousTotalCentavos': sum(pick(previousMonth, null)),
    'throughDay': throughDay,
  };
}

/// What an even week would have used by the end of day [dayNumber] (1 = Monday).
int evenPaceCentavos(int weeklyBudgetCentavos, int dayNumber) =>
    math.max(0, weeklyBudgetCentavos) * dayNumber.clamp(1, 7) ~/ 7;

/// `none`, `on-pace`, `fast`, `tight` or `over`.
String budgetPace(int weeklyBudgetCentavos, int spentCentavos, int dayNumber) {
  final summary =
      computeWeeklyBudgetSummary(weeklyBudgetCentavos, spentCentavos);
  if (weeklyBudgetCentavos <= 0) return 'none';
  if (summary.flag('isOverBudget')) return 'over';
  if (summary.whole('percentUsed') >= categoryWarningThresholdPercent) {
    return 'tight';
  }
  return summary.whole('spentCentavos') >
          evenPaceCentavos(weeklyBudgetCentavos, dayNumber)
      ? 'fast'
      : 'on-pace';
}

const Map<String, String> budgetPaceLabel = <String, String>{
  'on-pace': 'On pace',
  'fast': 'Spending fast',
  'tight': 'Getting tight',
  'over': 'Over budget',
};
