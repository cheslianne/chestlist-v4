library;

import 'dart:math' as math;

import 'js_compat.dart';

/// Focus timer and planned against actual time (ADR-015, ADR-025).

const List<String> focusCategories = <String>['studies', 'work', 'learning'];
const int maxFocusSessionSeconds = 4 * 60 * 60;

/// Minutes per label; unlabelled sessions are left out.
Json focusMinutesByCategory(Iterable<Json> sessions) => <String, Object?>{
      for (final category in focusCategories)
        category: jsRound(
          sessions
                  .where((s) => s['category'] == category)
                  .fold<int>(0, (sum, s) => sum + s.whole('durationSeconds')) /
              60,
        ),
    };

/// 95 is "1h 35m", 25 is "25m".
String formatFocusMinutes(num minutes) {
  final safe = math.max(0, jsRound(minutes));
  final hours = safe ~/ 60;
  final rest = safe % 60;
  if (hours == 0) return '${rest}m';
  return rest == 0 ? '${hours}h' : '${hours}h ${rest}m';
}

Json computePlannedVsActual(
  String date,
  List<Json> blocks,
  List<Json> sessions,
) {
  final planned = blocks.fold(
    0,
    (sum, b) =>
        sum + math.max(0, b.whole('endMinute') - b.whole('startMinute')),
  );
  final done = blocks.where((b) => b.flag('isCompleted')).length;
  final actual = jsRound(
    sessions.fold(
            0, (sum, s) => sum + math.max(0, s.whole('durationSeconds'))) /
        60,
  );
  final ratio = planned > 0
      ? math.min(200, jsRound(actual / planned * 100))
      : actual > 0
          ? 100
          : 0;
  final plannedText = formatFocusMinutes(planned);
  final actualText = formatFocusMinutes(actual);
  final blockWord = blocks.length == 1 ? 'block' : 'blocks';

  final String tone;
  final String summary;
  if (planned == 0 && actual == 0) {
    tone = 'open';
    summary =
        'No time blocks or focus sessions logged yet. Keep the day light or add a single gentle block.';
  } else if (planned == 0) {
    tone = 'steady';
    summary = 'You carved out $actualText of focused time across '
        '${sessions.length} ${sessions.length == 1 ? 'session' : 'sessions'} today.';
  } else if (actual == 0 && done > 0) {
    tone = 'steady';
    summary = '$done of ${blocks.length} planned time $blockWord checked off '
        '— great flow even without running the timer.';
  } else if (actual == 0) {
    tone = 'open';
    summary = '$plannedText planned across ${blocks.length} $blockWord. '
        'Tap Start whenever you want a gentle timer beside your plan.';
  } else if (ratio >= 80 && ratio <= 125) {
    tone = 'steady';
    summary =
        'Balanced pace: $actualText focused alongside $plannedText planned today.';
  } else if (ratio > 125) {
    tone = 'gentle';
    summary = 'Deep focus day ($actualText logged vs $plannedText planned) '
        '— remember to take a breather and hydrate.';
  } else {
    tone = 'gentle';
    summary = '$actualText focused out of $plannedText planned '
        '— every quiet block counts, and tomorrow is always fresh.';
  }
  return <String, Object?>{
    'date': date,
    'plannedMinutes': planned,
    'actualMinutes': actual,
    'sessionsCount': sessions.length,
    'completedBlocksCount': done,
    'totalBlocksCount': blocks.length,
    'ratioPct': ratio,
    'tone': tone,
    'summary': summary,
  };
}
