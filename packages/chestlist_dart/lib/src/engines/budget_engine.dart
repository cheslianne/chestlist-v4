library;

import '../models/analytics_models.dart';

/// Integer-centavo weekly budget & category cap pacing engine (ADR-071).
/// Shared between `services/dart-engine` and the 2027 Flutter companion app.
const int kCategoryWarningThresholdPercent = 80;

enum PacingStatus {
  onPace,
  caution,
  overBudget,
}

class CategoryCapInput {
  const CategoryCapInput({
    required this.name,
    required this.limitCentavos,
    required this.spentCentavos,
  });

  final String name;
  final int limitCentavos;
  final int spentCentavos;

  factory CategoryCapInput.fromJson(Map<String, dynamic> json) {
    return CategoryCapInput(
      name: (json['name'] as String?)?.trim() ?? 'General',
      limitCentavos: (json['limitCentavos'] as num?)?.toInt() ?? 0,
      spentCentavos: (json['spentCentavos'] as num?)?.toInt() ?? 0,
    );
  }
}

class CategoryCapAlert {
  const CategoryCapAlert({
    required this.name,
    required this.limitCentavos,
    required this.spentCentavos,
    required this.remainingCentavos,
    required this.percentUsed,
    required this.severity,
  });

  final String name;
  final int limitCentavos;
  final int spentCentavos;
  final int remainingCentavos;
  final int percentUsed;
  final String severity;

  Map<String, Object?> toJson() => <String, Object?>{
        'name': name,
        'limitCentavos': limitCentavos,
        'spentCentavos': spentCentavos,
        'remainingCentavos': remainingCentavos,
        'percentUsed': percentUsed,
        'severity': severity,
      };
}

class WeeklyPacingReport {
  const WeeklyPacingReport({
    required this.allowanceCentavos,
    required this.spentCentavos,
    required this.remainingCentavos,
    required this.daysLeft,
    required this.safeDailyCentavos,
    required this.percentUsed,
    required this.status,
    required this.alerts,
  });

  final int allowanceCentavos;
  final int spentCentavos;
  final int remainingCentavos;
  final int daysLeft;
  final int safeDailyCentavos;
  final int percentUsed;
  final PacingStatus status;
  final List<CategoryCapAlert> alerts;

  Map<String, Object?> toJson() => <String, Object?>{
        'allowanceCentavos': allowanceCentavos,
        'allowanceFormatted': formatPhpCentavos(allowanceCentavos),
        'spentCentavos': spentCentavos,
        'spentFormatted': formatPhpCentavos(spentCentavos),
        'remainingCentavos': remainingCentavos,
        'remainingFormatted': formatPhpCentavos(remainingCentavos),
        'daysLeft': daysLeft,
        'safeDailyCentavos': safeDailyCentavos,
        'safeDailyFormatted': formatPhpCentavos(safeDailyCentavos),
        'percentUsed': percentUsed,
        'status': status.name,
        'alerts': alerts.map((a) => a.toJson()).toList(),
      };
}

WeeklyPacingReport evaluateWeeklyBudgetPacing({
  required int allowanceCentavos,
  required int spentCentavos,
  required int daysLeft,
  List<CategoryCapInput> categoryCaps = const <CategoryCapInput>[],
}) {
  final safeAllowance = allowanceCentavos < 0 ? 0 : allowanceCentavos;
  final safeSpent = spentCentavos < 0 ? 0 : spentCentavos;
  final clampedDays = daysLeft.clamp(1, 7);
  final remaining = safeAllowance - safeSpent;
  final safeDaily = remaining <= 0 ? 0 : remaining ~/ clampedDays;
  final percentUsed =
      safeAllowance == 0 ? 0 : ((safeSpent * 100) / safeAllowance).round();

  final elapsedDays = 8 - clampedDays;
  final expectedPercent = ((elapsedDays / 7) * 100).round();

  final PacingStatus status;
  if (remaining < 0 || percentUsed >= 100) {
    status = PacingStatus.overBudget;
  } else if (percentUsed > expectedPercent + 12 || percentUsed >= 85) {
    status = PacingStatus.caution;
  } else {
    status = PacingStatus.onPace;
  }

  final alerts = <CategoryCapAlert>[];
  for (final cap in categoryCaps) {
    if (cap.limitCentavos <= 0) continue;
    final pct = ((cap.spentCentavos * 100) / cap.limitCentavos).round();
    if (pct >= kCategoryWarningThresholdPercent) {
      alerts.add(
        CategoryCapAlert(
          name: cap.name,
          limitCentavos: cap.limitCentavos,
          spentCentavos: cap.spentCentavos,
          remainingCentavos: (cap.limitCentavos - cap.spentCentavos).clamp(0, cap.limitCentavos),
          percentUsed: pct,
          severity: pct >= 100 ? 'reached' : 'warning',
        ),
      );
    }
  }
  alerts.sort((a, b) => b.percentUsed.compareTo(a.percentUsed));

  return WeeklyPacingReport(
    allowanceCentavos: safeAllowance,
    spentCentavos: safeSpent,
    remainingCentavos: remaining,
    daysLeft: clampedDays,
    safeDailyCentavos: safeDaily,
    percentUsed: percentUsed,
    status: status,
    alerts: alerts,
  );
}
