library;

import '../models/analytics_models.dart';

/// Alkansya savings goal projection & Snowball vs. Avalanche debt payoff engine.
class SavingsGoalProjection {
  const SavingsGoalProjection({
    required this.targetCentavos,
    required this.savedCentavos,
    required this.remainingCentavos,
    required this.percentComplete,
    required this.weeksToGoal,
    required this.milestoneBadge,
  });

  final int targetCentavos;
  final int savedCentavos;
  final int remainingCentavos;
  final int percentComplete;
  final int? weeksToGoal;
  final String milestoneBadge;

  Map<String, Object?> toJson() => <String, Object?>{
        'targetCentavos': targetCentavos,
        'targetFormatted': formatPhpCentavos(targetCentavos),
        'savedCentavos': savedCentavos,
        'savedFormatted': formatPhpCentavos(savedCentavos),
        'remainingCentavos': remainingCentavos,
        'remainingFormatted': formatPhpCentavos(remainingCentavos),
        'percentComplete': percentComplete,
        'weeksToGoal': weeksToGoal,
        'milestoneBadge': milestoneBadge,
      };
}

SavingsGoalProjection projectAlkansyaGoal({
  required int targetCentavos,
  required int savedCentavos,
  required int weeklyDepositCentavos,
}) {
  final target = targetCentavos < 0 ? 0 : targetCentavos;
  final saved = savedCentavos < 0 ? 0 : savedCentavos;
  final remaining = (target - saved).clamp(0, target);
  final pct = target == 0 ? 100 : ((saved * 100) / target).round().clamp(0, 100);
  final weeks = remaining == 0
      ? 0
      : (weeklyDepositCentavos > 0
          ? (remaining / weeklyDepositCentavos).ceil()
          : null);

  final String badge;
  if (pct >= 100) {
    badge = 'Goal reached';
  } else if (pct >= 75) {
    badge = 'Final stretch';
  } else if (pct >= 50) {
    badge = 'Halfway there';
  } else if (pct >= 25) {
    badge = 'Steady sprout';
  } else {
    badge = 'First seeds';
  }

  return SavingsGoalProjection(
    targetCentavos: target,
    savedCentavos: saved,
    remainingCentavos: remaining,
    percentComplete: pct,
    weeksToGoal: weeks,
    milestoneBadge: badge,
  );
}

class DebtAccountInput {
  const DebtAccountInput({
    required this.id,
    required this.name,
    required this.balanceCentavos,
    required this.aprPercent,
    required this.minPaymentCentavos,
  });

  final String id;
  final String name;
  final int balanceCentavos;
  final double aprPercent;
  final int minPaymentCentavos;

  factory DebtAccountInput.fromJson(Map<String, dynamic> json) {
    return DebtAccountInput(
      id: (json['id'] as String?)?.trim() ?? '',
      name: (json['name'] as String?)?.trim() ?? 'Debt',
      balanceCentavos: (json['balanceCentavos'] as num?)?.toInt() ?? 0,
      aprPercent: (json['aprPercent'] as num?)?.toDouble() ?? 0.0,
      minPaymentCentavos: (json['minPaymentCentavos'] as num?)?.toInt() ?? 0,
    );
  }
}

class DebtPayoffStrategySummary {
  const DebtPayoffStrategySummary({
    required this.strategy,
    required this.monthsToDebtFree,
    required this.totalInterestCentavos,
    required this.payoffOrder,
  });

  final String strategy;
  final int monthsToDebtFree;
  final int totalInterestCentavos;
  final List<String> payoffOrder;

  Map<String, Object?> toJson() => <String, Object?>{
        'strategy': strategy,
        'monthsToDebtFree': monthsToDebtFree,
        'totalInterestCentavos': totalInterestCentavos,
        'totalInterestFormatted': formatPhpCentavos(totalInterestCentavos),
        'payoffOrder': payoffOrder,
      };
}

class DebtPayoffComparison {
  const DebtPayoffComparison({
    required this.snowball,
    required this.avalanche,
    required this.recommendedStrategy,
    required this.interestSavedCentavos,
  });

  final DebtPayoffStrategySummary snowball;
  final DebtPayoffStrategySummary avalanche;
  final String recommendedStrategy;
  final int interestSavedCentavos;

  Map<String, Object?> toJson() => <String, Object?>{
        'snowball': snowball.toJson(),
        'avalanche': avalanche.toJson(),
        'recommendedStrategy': recommendedStrategy,
        'interestSavedCentavos': interestSavedCentavos,
        'interestSavedFormatted': formatPhpCentavos(interestSavedCentavos),
      };
}

DebtPayoffComparison compareDebtPayoffStrategies({
  required List<DebtAccountInput> debts,
  required int monthlyBudgetCentavos,
  int maxMonths = 120,
}) {
  final snowball = _simulateDebtStrategy(
    debts: debts,
    monthlyBudgetCentavos: monthlyBudgetCentavos,
    strategy: 'snowball',
    maxMonths: maxMonths,
  );
  final avalanche = _simulateDebtStrategy(
    debts: debts,
    monthlyBudgetCentavos: monthlyBudgetCentavos,
    strategy: 'avalanche',
    maxMonths: maxMonths,
  );

  final saved = (snowball.totalInterestCentavos - avalanche.totalInterestCentavos)
      .clamp(0, snowball.totalInterestCentavos);
  final recommended = saved > 0 ? 'avalanche' : 'snowball';

  return DebtPayoffComparison(
    snowball: snowball,
    avalanche: avalanche,
    recommendedStrategy: recommended,
    interestSavedCentavos: saved,
  );
}

DebtPayoffStrategySummary _simulateDebtStrategy({
  required List<DebtAccountInput> debts,
  required int monthlyBudgetCentavos,
  required String strategy,
  required int maxMonths,
}) {
  final balances = <String, int>{};
  final active = <DebtAccountInput>[];
  for (final d in debts) {
    if (d.balanceCentavos > 0) {
      active.add(d);
      balances[d.id.isEmpty ? d.name : d.id] = d.balanceCentavos;
    }
  }
  if (active.isEmpty) {
    return DebtPayoffStrategySummary(
      strategy: strategy,
      monthsToDebtFree: 0,
      totalInterestCentavos: 0,
      payoffOrder: const <String>[],
    );
  }

  final ordered = List<DebtAccountInput>.from(active);
  if (strategy == 'snowball') {
    ordered.sort((a, b) => a.balanceCentavos.compareTo(b.balanceCentavos));
  } else {
    ordered.sort((a, b) => b.aprPercent.compareTo(a.aprPercent));
  }

  var totalInterest = 0;
  var months = 0;
  final payoffOrder = <String>[];

  while (months < maxMonths && balances.values.any((v) => v > 0)) {
    months += 1;
    // 1. Accrue monthly interest in integer centavos
    for (final d in ordered) {
      final key = d.id.isEmpty ? d.name : d.id;
      final bal = balances[key] ?? 0;
      if (bal <= 0) continue;
      final monthlyRate = (d.aprPercent / 100.0) / 12.0;
      final interest = (bal * monthlyRate).round();
      balances[key] = bal + interest;
      totalInterest += interest;
    }

    // 2. Pay minimum payments first
    var remainingBudget = monthlyBudgetCentavos;
    for (final d in ordered) {
      final key = d.id.isEmpty ? d.name : d.id;
      final bal = balances[key] ?? 0;
      if (bal <= 0 || remainingBudget <= 0) continue;
      final minPay = d.minPaymentCentavos > 0 ? d.minPaymentCentavos : 0;
      final pay = minPay.clamp(0, bal).clamp(0, remainingBudget);
      balances[key] = bal - pay;
      remainingBudget -= pay;
      if (balances[key] == 0 && !payoffOrder.contains(d.name)) {
        payoffOrder.add(d.name);
      }
    }

    // 3. Apply remaining budget according to strategy order
    for (final d in ordered) {
      final key = d.id.isEmpty ? d.name : d.id;
      final bal = balances[key] ?? 0;
      if (bal <= 0 || remainingBudget <= 0) continue;
      final pay = bal.clamp(0, remainingBudget);
      balances[key] = bal - pay;
      remainingBudget -= pay;
      if (balances[key] == 0 && !payoffOrder.contains(d.name)) {
        payoffOrder.add(d.name);
      }
    }
  }

  return DebtPayoffStrategySummary(
    strategy: strategy,
    monthsToDebtFree: months,
    totalInterestCentavos: totalInterest,
    payoffOrder: payoffOrder,
  );
}
