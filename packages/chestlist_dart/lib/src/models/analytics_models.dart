/// Pure Dart 3 integer-centavo & Year-in-Numbers / 2027 Wrapped analytics
/// aligned with R-1..R-5, ADR-045, ADR-054, and ADR-063.
library;

/// Formats integer PHP centavos strictly without floating-point arithmetic (R-1..R-5).
String formatPhpCentavos(int centavos) {
  final negative = centavos < 0;
  final abs = centavos.abs();
  final whole = abs ~/ 100;
  final frac = abs % 100;

  final wholeStr = whole.toString();
  final buf = StringBuffer();
  for (var i = 0; i < wholeStr.length; i++) {
    if (i > 0 && (wholeStr.length - i) % 3 == 0) {
      buf.write(',');
    }
    buf.write(wholeStr[i]);
  }

  final sign = negative ? '-' : '';
  if (frac == 0) {
    return '$sign₱${buf.toString()}';
  }
  return '$sign₱${buf.toString()}.${frac.toString().padLeft(2, '0')}';
}

class DailyStatInput {
  const DailyStatInput({
    required this.date,
    this.checkedIn = false,
    this.checkinWater = 0,
    this.hydrationCups = 0,
    this.steps = 0,
    this.tasksDone = 0,
    this.habitTicks = 0,
    this.moods = const <String>[],
  });

  final String date;
  final bool checkedIn;
  final int checkinWater;
  final int hydrationCups;
  final int steps;
  final int tasksDone;
  final int habitTicks;
  final List<String> moods;

  factory DailyStatInput.fromJson(Map<String, dynamic> json) => DailyStatInput(
        date: json['date'] as String,
        checkedIn: (json['checkedIn'] as bool?) ?? false,
        checkinWater: (json['checkinWater'] as num?)?.toInt() ?? 0,
        hydrationCups: (json['hydrationCups'] as num?)?.toInt() ?? 0,
        steps: (json['steps'] as num?)?.toInt() ?? 0,
        tasksDone: (json['tasksDone'] as num?)?.toInt() ?? 0,
        habitTicks: (json['habitTicks'] as num?)?.toInt() ?? 0,
        moods: ((json['moods'] as List<dynamic>?) ?? const <dynamic>[])
            .map((e) => e.toString())
            .toList(),
      );
}

class MonthlyGoalInput {
  const MonthlyGoalInput({
    required this.month,
    required this.achieved,
  });

  final int month; // 1..12
  final bool achieved;

  factory MonthlyGoalInput.fromJson(Map<String, dynamic> json) =>
      MonthlyGoalInput(
        month: (json['month'] as num).toInt(),
        achieved: (json['achieved'] as bool?) ?? false,
      );
}

class MonthGoalBox {
  const MonthGoalBox({
    required this.month,
    required this.done,
    required this.total,
    required this.ratio,
  });

  final int month;
  final int done;
  final int total;
  final double ratio;

  Map<String, Object?> toJson() => <String, Object?>{
        'month': month,
        'done': done,
        'total': total,
        'ratio': ratio,
      };
}

class YearSummaryResult {
  const YearSummaryResult({
    required this.year,
    required this.daysCheckedIn,
    required this.totalTasksDone,
    required this.totalHabitTicks,
    required this.totalWaterGlasses,
    required this.averageWaterPerLoggedDay,
    required this.totalSteps,
    required this.bestStepDay,
    required this.bestStepCount,
    required this.totalSpentCentavos,
    required this.totalSavedCentavos,
    required this.topMoods,
    required this.monthGoalBoxes,
  });

  final int year;
  final int daysCheckedIn;
  final int totalTasksDone;
  final int totalHabitTicks;
  final int totalWaterGlasses;
  final double averageWaterPerLoggedDay;
  final int totalSteps;
  final String? bestStepDay;
  final int bestStepCount;
  final int totalSpentCentavos;
  final int totalSavedCentavos;
  final List<Map<String, Object?>> topMoods;
  final List<MonthGoalBox> monthGoalBoxes;

  Map<String, Object?> toJson() => <String, Object?>{
        'year': year,
        'daysCheckedIn': daysCheckedIn,
        'totalTasksDone': totalTasksDone,
        'totalHabitTicks': totalHabitTicks,
        'totalWaterGlasses': totalWaterGlasses,
        'averageWaterPerLoggedDay': averageWaterPerLoggedDay,
        'totalSteps': totalSteps,
        'bestStepDay': bestStepDay,
        'bestStepCount': bestStepCount,
        'totalSpentCentavos': totalSpentCentavos,
        'totalSpentFormatted': formatPhpCentavos(totalSpentCentavos),
        'totalSavedCentavos': totalSavedCentavos,
        'totalSavedFormatted': formatPhpCentavos(totalSavedCentavos),
        'topMoods': topMoods,
        'monthGoalBoxes': monthGoalBoxes.map((b) => b.toJson()).toList(),
      };
}

/// Computes unified Year-in-Numbers & Wrapped totals (ADR-045, ADR-054, ADR-063).
YearSummaryResult computeYearSummary({
  required int year,
  required List<DailyStatInput> days,
  required List<MonthlyGoalInput> monthlyGoals,
  int totalSpentCentavos = 0,
  int totalSavedCentavos = 0,
}) {
  var daysCheckedIn = 0;
  var totalTasksDone = 0;
  var totalHabitTicks = 0;
  var totalWaterGlasses = 0;
  var waterLoggedDays = 0;
  var totalSteps = 0;
  String? bestStepDay;
  var bestStepCount = 0;
  final moodCounts = <String, int>{};

  for (final d in days) {
    if (d.checkedIn) daysCheckedIn++;
    totalTasksDone += d.tasksDone;
    totalHabitTicks += d.habitTicks;

    // ADR-045: count the higher of check-in water and hydration-tracker cups per day
    final dayWater = d.checkinWater > d.hydrationCups
        ? d.checkinWater
        : d.hydrationCups;
    if (dayWater > 0) {
      totalWaterGlasses += dayWater;
      waterLoggedDays++;
    }

    if (d.steps > 0) {
      totalSteps += d.steps;
      if (d.steps > bestStepCount) {
        bestStepCount = d.steps;
        bestStepDay = d.date;
      }
    }

    for (final m in d.moods) {
      final clean = m.trim().toLowerCase();
      if (clean.isEmpty) continue;
      moodCounts[clean] = (moodCounts[clean] ?? 0) + 1;
    }
  }

  final sortedMoods = moodCounts.entries.toList()
    ..sort((a, b) => b.value.compareTo(a.value));

  final boxes = List<MonthGoalBox>.generate(12, (idx) {
    final month = idx + 1;
    final inMonth = monthlyGoals.where((g) => g.month == month).toList();
    final total = inMonth.length;
    final done = inMonth.where((g) => g.achieved).length;
    final ratio = total == 0 ? 0.0 : done / total;
    return MonthGoalBox(month: month, done: done, total: total, ratio: ratio);
  });

  final avgWater = waterLoggedDays == 0
      ? 0.0
      : double.parse((totalWaterGlasses / waterLoggedDays).toStringAsFixed(1));

  return YearSummaryResult(
    year: year,
    daysCheckedIn: daysCheckedIn,
    totalTasksDone: totalTasksDone,
    totalHabitTicks: totalHabitTicks,
    totalWaterGlasses: totalWaterGlasses,
    averageWaterPerLoggedDay: avgWater,
    totalSteps: totalSteps,
    bestStepDay: bestStepDay,
    bestStepCount: bestStepCount,
    totalSpentCentavos: totalSpentCentavos,
    totalSavedCentavos: totalSavedCentavos,
    topMoods: sortedMoods
        .take(5)
        .map((e) => <String, Object?>{'mood': e.key, 'count': e.value})
        .toList(),
    monthGoalBoxes: boxes,
  );
}
