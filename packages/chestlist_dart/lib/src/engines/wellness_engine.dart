library;

/// Energy & Cycle 4-phase rhythm estimator + gentle day-plan capacity engine.
/// Uses soft, non-alarming guidance and supports Discrete Mode neutral phrasing.
class CycleRhythmReport {
  const CycleRhythmReport({
    required this.cycleDay,
    required this.phase,
    required this.discreteLabel,
    required this.suggestedFocusBlocks,
    required this.guidance,
    required this.hydrationTargetCups,
  });

  final int cycleDay;
  final String phase;
  final String discreteLabel;
  final int suggestedFocusBlocks;
  final String guidance;
  final int hydrationTargetCups;

  Map<String, Object?> toJson() => <String, Object?>{
        'cycleDay': cycleDay,
        'phase': phase,
        'discreteLabel': discreteLabel,
        'suggestedFocusBlocks': suggestedFocusBlocks,
        'guidance': guidance,
        'hydrationTargetCups': hydrationTargetCups,
      };
}

CycleRhythmReport evaluateEnergyCycleRhythm({
  required int daysSinceLastPeriodStart,
  required int energyLevel,
  int averageCycleLength = 28,
  double? sleepHours,
}) {
  final cycleLen = averageCycleLength.clamp(21, 40);
  final cycleDay = ((daysSinceLastPeriodStart % cycleLen) + cycleLen) % cycleLen + 1;
  final energy = energyLevel.clamp(1, 5);

  final String phase;
  final String discreteLabel;
  final String baseTip;
  var baseBlocks = 3;
  var waterCups = 8;

  if (cycleDay <= 5) {
    phase = 'Menstrual';
    discreteLabel = 'Restorative rhythm';
    baseTip = 'Keep the day gentle: prioritize 1 essential block, warm meals, and early rest.';
    baseBlocks = 2;
    waterCups = 9;
  } else if (cycleDay <= 13) {
    phase = 'Follicular';
    discreteLabel = 'Rising rhythm';
    baseTip = 'Great window for creative drafts, learning new modules, and mapping the week.';
    baseBlocks = 4;
  } else if (cycleDay <= 16) {
    phase = 'Ovulatory';
    discreteLabel = 'Peak rhythm';
    baseTip = 'Strong social and analytical energy—ideal for presentations and Top 3 sprints.';
    baseBlocks = 4;
  } else {
    phase = 'Luteal';
    discreteLabel = 'Steady rhythm';
    baseTip = 'Great for closing open loops, organizing finances, and protecting an earlier bedtime.';
    baseBlocks = 3;
    waterCups = 9;
  }

  // Adjust suggested focus blocks by live energy and sleep debt
  var blocks = baseBlocks;
  if (energy <= 2) {
    blocks = (blocks - 2).clamp(1, 4);
  } else if (energy == 3) {
    blocks = (blocks - 1).clamp(1, 4);
  } else if (energy == 5 && cycleDay > 5) {
    blocks = (blocks + 1).clamp(1, 5);
  }

  if (sleepHours != null && sleepHours < 6.0) {
    blocks = (blocks - 1).clamp(1, 4);
    waterCups += 1;
  }

  return CycleRhythmReport(
    cycleDay: cycleDay,
    phase: phase,
    discreteLabel: discreteLabel,
    suggestedFocusBlocks: blocks,
    guidance: baseTip,
    hydrationTargetCups: waterCups,
  );
}

/// Computes current consecutive habit streak up to `todayIso` (YYYY-MM-DD).
int computeHabitStreak({
  required Iterable<String> completedDatesIso,
  required String todayIso,
}) {
  final set = completedDatesIso.toSet();
  final today = DateTime.tryParse('${todayIso}T00:00:00Z');
  if (today == null) return 0;

  var cursor = today;
  var streak = 0;

  // Allow streak to continue if today hasn't been ticked yet, starting from yesterday.
  if (!set.contains(_isoDate(cursor))) {
    cursor = cursor.subtract(const Duration(days: 1));
  }

  while (set.contains(_isoDate(cursor))) {
    streak += 1;
    cursor = cursor.subtract(const Duration(days: 1));
  }
  return streak;
}

String _isoDate(DateTime dt) {
  final y = dt.year.toString().padLeft(4, '0');
  final m = dt.month.toString().padLeft(2, '0');
  final d = dt.day.toString().padLeft(2, '0');
  return '$y-$m-$d';
}
