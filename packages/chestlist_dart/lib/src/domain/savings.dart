library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Alkansya savings pace and progress (R-12 to R-16). Integer centavos only.

Json computeSavingsProgress({
  required int targetCentavos,
  required int savedCentavos,
  required String startDate,
  required String deadline,
  required String todayDate,
}) {
  final target = math.max(1, targetCentavos);
  final saved = math.max(0, savedCentavos);
  final remaining = math.max(0, target - saved);
  final totalDays = math.max(1, diffCalendarDays(startDate, deadline));
  final daysElapsed = math.max(0, diffCalendarDays(startDate, todayDate));
  final rawDaysLeft = diffCalendarDays(todayDate, deadline);
  final daysLeft = math.max(0, rawDaysLeft);
  final isReached = saved >= target;
  final perDay = isReached ? 0 : (remaining / math.max(1, daysLeft)).ceil();

  // R-13: off pace when time used is at least 10% ahead of money saved.
  final elapsedRatio = math.min(1, daysElapsed / totalDays);
  final savedRatio = math.min(1, saved / target);

  return <String, Object?>{
    'savedCentavos': saved,
    'remainingCentavos': remaining,
    'percentage': math.min(100, jsRound(saved / target * 100)),
    'daysLeft': daysLeft,
    'totalDays': totalDays,
    'daysElapsed': daysElapsed,
    'requiredPerDayCentavos': perDay,
    'requiredPerWeekCentavos': isReached ? 0 : math.min(remaining, perDay * 7),
    'isOffPace':
        !isReached && daysElapsed > 0 && elapsedRatio - savedRatio >= 0.1,
    'isDeadlinePassed': rawDaysLeft < 0 && !isReached,
    'isReached': isReached,
  };
}

/// Weekly running total across [goals] for the last [weeks] weeks, with an even
/// pace line (ADR-053). Withdrawals are negative deposits.
List<Json> savingsGrowth(Iterable<Json> goals, String today, {int weeks = 12}) {
  final points = <Json>[];
  for (var week = weeks - 1; week >= 0; week--) {
    final date = addCalendarDays(today, -week * 7);
    var saved = 0;
    var pace = 0;
    for (final goal in goals) {
      for (final deposit in goal.rows('deposits')) {
        if (deposit.text('date').compareTo(date) <= 0) {
          saved += deposit.whole('amountCentavos');
        }
      }
      final target = goal.whole('targetCentavos');
      final elapsed = diffCalendarDays(goal.text('startDate'), date);
      final length =
          diffCalendarDays(goal.text('startDate'), goal.text('deadline'));
      if (elapsed >= 0 && target > 0) {
        pace +=
            jsRound(target * (length > 0 ? math.min(1, elapsed / length) : 1));
      }
    }
    points.add(<String, Object?>{
      'date': date,
      'savedCentavos': math.max(0, saved),
      'paceCentavos': pace,
    });
  }
  return points;
}

/// A goal history row's amount: withdrawals count as negative.
int signedGoalMovementCentavos(num amountCentavos, [String? kind]) {
  final amount = amountCentavos.truncate().abs();
  return kind == 'withdrawal' ? -amount : amount;
}

/// Why a withdrawal can't go ahead, or null when it can.
String? validateGoalWithdrawal({
  required int savedCentavos,
  required int amountCentavos,
}) {
  if (amountCentavos <= 0) return 'INVALID_AMOUNT';
  if (amountCentavos > math.max(0, savedCentavos)) {
    return 'INSUFFICIENT_SAVINGS';
  }
  return null;
}
