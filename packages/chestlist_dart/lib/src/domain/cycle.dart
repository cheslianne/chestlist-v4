library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Menstrual cycle phases and calendar (R-43, ADR-020, ADR-023). A personal
/// planning guide, never medical advice.

const String cycleNonMedicalDisclaimer =
    'Personal wellness & planning guide only — not medical advice, diagnosis, or contraception.';

int clampCycleLength(num? value) =>
    value == null || !value.isFinite ? 28 : jsRound(value).clamp(20, 45);

int clampPeriodLength(num? value) =>
    value == null || !value.isFinite ? 5 : jsRound(value).clamp(2, 10);

/// Neutral wording for Discrete Mode.
String getDiscreteCycleLabel(String? phase) => switch (phase) {
      'Menstrual' => 'Rest day · Gentle pace',
      'Follicular' => 'Fresh energy · Good focus',
      'Ovulatory' => 'Peak energy · Strong momentum',
      'Luteal' => 'Steady pace · Wind-down care',
      _ => 'Check-in ready',
    };

String getCyclePhaseCue(String? phase) => switch (phase) {
      'Menstrual' =>
        'Energy is naturally softer right now. Keep tasks light and protect rest.',
      'Follicular' =>
        'Energy is rising — a great window for starting fresh projects and deep study.',
      'Ovulatory' =>
        'Peak clarity and social energy — ideal for presentations, errands, or big milestones.',
      'Luteal' =>
        'Steady focus for wrapping things up, then ease off as your next cycle approaches.',
      _ =>
        'Log your latest period start date to see your gentle phase estimate.',
    };

/// The phase of a 1-based cycle day. The ovulatory window is three days around
/// 14 days before the next cycle.
String classifyCycleDayPhase(
    num cycleDay, num avgCycleLength, num avgPeriodLength) {
  final cycle = clampCycleLength(avgCycleLength);
  final period = math.min(clampPeriodLength(avgPeriodLength), cycle - 6);
  final day = (math.max(1, jsRound(cycleDay)) - 1) % cycle + 1;
  if (day <= period) return 'Menstrual';
  final ovulation = math.max(period + 2, cycle - 14);
  if (day < math.max(period + 1, ovulation - 1)) return 'Follicular';
  return day <= math.min(cycle - 1, ovulation + 1) ? 'Ovulatory' : 'Luteal';
}

/// Cycle day, phase and next expected period on [targetDate].
Json computeCycleStatus(String targetDate, Json settings, Iterable<Json> logs) {
  final cycle = clampCycleLength(settings.numOrNull('avgCycleLength'));
  final period = clampPeriodLength(settings.numOrNull('avgPeriodLength'));
  final tracking = settings.flag('trackingEnabled');

  Json? latest;
  for (final log in logs) {
    final start = log.text('periodStartDate');
    if (start.compareTo(targetDate) <= 0 &&
        (latest == null ||
            start.compareTo(latest.text('periodStartDate')) > 0)) {
      latest = log;
    }
  }

  if (!tracking || latest == null) {
    return <String, Object?>{
      'trackingEnabled': tracking,
      'hasLogs': !tracking && logs.isNotEmpty,
      'cycleDay': null,
      'phase': null,
      'phaseCue': tracking
          ? getCyclePhaseCue(null)
          : 'Menstrual cycle tracking is off. Turn it on anytime to sync your energy & planning.',
      'discreteLabel': getDiscreteCycleLabel(null),
      'lastPeriodStart': null,
      'nextPeriodDate': null,
      'daysUntilNextPeriod': null,
      'isPeriodActive': false,
      'avgCycleLength': cycle,
      'avgPeriodLength': period,
    };
  }

  final start = latest.text('periodStartDate');
  final end = latest.textOrNull('periodEndDate');
  final elapsed = diffCalendarDays(start, targetDate);
  final active =
      end != null ? targetDate.compareTo(end) <= 0 : elapsed + 1 <= period;
  final phase =
      active ? 'Menstrual' : classifyCycleDayPhase(elapsed + 1, cycle, period);
  final next = addCalendarDays(start, (elapsed ~/ cycle + 1) * cycle);
  return <String, Object?>{
    'trackingEnabled': true,
    'hasLogs': true,
    'cycleDay': elapsed + 1,
    'phase': phase,
    'phaseCue': getCyclePhaseCue(phase),
    'discreteLabel': getDiscreteCycleLabel(phase),
    'lastPeriodStart': start,
    'nextPeriodDate': next,
    'daysUntilNextPeriod': diffCalendarDays(targetDate, next),
    'isPeriodActive': active,
    'avgCycleLength': cycle,
    'avgPeriodLength': period,
  };
}

/// One entry per day of a month (1 to 12) for the cycle calendar.
List<Json> buildCycleCalendarMap(
  int year,
  int month,
  Json settings,
  List<Json> logs,
) {
  final cycle = clampCycleLength(settings.numOrNull('avgCycleLength'));
  final period = clampPeriodLength(settings.numOrNull('avgPeriodLength'));
  final empty = !settings.flag('trackingEnabled') || logs.isEmpty;
  return <Json>[
    for (var day = 1; day <= DateTime.utc(year, month + 1, 0).day; day++)
      () {
        final date = '$year-${pad2(month)}-${pad2(day)}';
        final status = empty
            ? const <String, Object?>{}
            : computeCycleStatus(date, settings, logs);
        final logged = !empty &&
            logs.any((log) {
              final start = log.text('periodStartDate');
              final end = log.filled('periodEndDate') ??
                  addCalendarDays(start, period - 1);
              return date.compareTo(start) >= 0 && date.compareTo(end) <= 0;
            });
        final cycleDay = status.numOrNull('cycleDay')?.toInt();
        return <String, Object?>{
          'date': date,
          'cycleDay': cycleDay,
          'phase': status['phase'],
          'isLoggedPeriod': logged,
          'isPredictedPeriod': !logged &&
              cycleDay != null &&
              cycleDay > cycle &&
              (cycleDay - 1) % cycle < period,
        };
      }(),
  ];
}
