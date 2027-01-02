library;

import 'js_compat.dart';
import 'tasks.dart';

/// Keeps the daily check-in in step with the Overview energy picker, the
/// Planner Top 3 and the End-of-Day win (ADR-034).

const Map<String, int> _levelToNumber = <String, int>{
  'rest': 1,
  '30': 2,
  '50': 3,
  '100': 4,
};

/// Check-in energy 1 to 5 as an Overview level.
String energyNumberToLevel(num energy) => energy <= 1
    ? 'rest'
    : energy == 2
        ? '30'
        : energy == 3
            ? '50'
            : '100';

/// The energy to show. The Overview level is always the newest answer; the 1 to
/// 5 value is kept when it agrees with it.
int? resolveCheckinEnergy(int? checkinEnergy, String? overviewLevel) {
  if (overviewLevel == null || overviewLevel.isEmpty) return checkinEnergy;
  return checkinEnergy != null &&
          energyNumberToLevel(checkinEnergy) == overviewLevel
      ? checkinEnergy
      : _levelToNumber[overviewLevel];
}

/// The day's starred Planner tasks, in Planner order.
List<Json> top3ForDate(Iterable<Json> tasks, String date) => stableSorted(
      tasks.where((t) => t.flag('isTopThree') && t['scheduledDate'] == date),
      (a, b) {
        final place = placeOf(a).compareTo(placeOf(b));
        return place != 0
            ? place
            : a.text('createdAt').compareTo(b.text('createdAt'));
      },
    )
        .take(topThreeLimit)
        .map((t) => <String, Object?>{
              'id': t['id'],
              'title': t['title'],
              'done': t['status'] == 'done',
            })
        .toList();

/// The Planner Top 3 when there is one, else what was typed.
List<Json> resolvePriorities(Iterable<Json> saved, Iterable<Json> top3) => top3
        .isEmpty
    ? saved.map((p) => <String, Object?>{...p}).toList()
    : top3
        .map((t) => <String, Object?>{'text': t['title'], 'done': t['done']})
        .toList();

/// `{create, update, unstar}`: how to make the Top 3 match the check-in. Tasks
/// that left the list are unstarred, never deleted.
Json planTop3Sync(Iterable<Json> priorities, Iterable<Json> top3) {
  String key(Object? title) => collapseSpaces('$title').toLowerCase();
  final create = <Json>[];
  final update = <Json>[];
  final remaining = top3.toList();
  for (final priority in priorities.take(topThreeLimit)) {
    final title = priority.text('text').trim();
    if (title.isEmpty) continue;
    final at = remaining.indexWhere((t) => key(t['title']) == key(title));
    if (at < 0) {
      create.add(<String, Object?>{'title': title, 'done': priority['done']});
      continue;
    }
    final match = remaining.removeAt(at);
    if (match['done'] != priority['done']) {
      update
          .add(<String, Object?>{'id': match['id'], 'done': priority['done']});
    }
  }
  return <String, Object?>{
    'create': create,
    'update': update,
    'unstar': <Object?>[for (final task in remaining) task['id']],
  };
}

/// Copy the good thing into the End-of-Day win unless the win holds something
/// else she wrote.
bool shouldCopyPositiveToWin(String next, String previous, String currentWin) {
  final win = currentWin.trim();
  return next.trim().isNotEmpty && (win.isEmpty || win == previous.trim());
}

String resolvePositive(String savedPositive, String eodWin) =>
    savedPositive.trim().isEmpty ? eodWin.trim() : savedPositive;

/// Glasses a day, 1 to 20; anything else is 8.
int normalizeWaterGoal(Object? value) {
  final number = jsNumber(value);
  final goal = number.isFinite ? jsRound(number) : 0;
  return goal < 1 || goal > 20 ? 8 : goal;
}

/// Trimmed, single-spaced and at most 40 characters; null when empty.
String? cleanDisplayName(String value) {
  final name = takeChars(collapseSpaces(value), 40).trim();
  return name.isEmpty ? null : name;
}
