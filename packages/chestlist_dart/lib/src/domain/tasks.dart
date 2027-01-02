library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';
import 'planner.dart';

/// One task list (ADR-046) and its time plan blocks (ADR-083).

const int topThreeLimit = 3;
const int _unplaced = 9007199254740991;

/// The day a task belongs to: scheduled, else due, else none (Inbox).
String? taskDay(Json task) =>
    task.textOrNull('scheduledDate') ?? task.textOrNull('dueDate');

/// Where a task was placed by hand; 0 means never, so it sorts last.
int placeOf(Json task) {
  final order = task.whole('sortOrder');
  return order > 0 ? order : _unplaced;
}

int _rank(Json task) => priorityRank[task['priority']] ?? 2;

int _byListOrder(Json a, Json b) {
  final starA = a.flag('isTopThree');
  if (starA != b.flag('isTopThree')) return starA ? -1 : 1;
  final doneA = a['status'] == 'done';
  if (doneA != (b['status'] == 'done')) return doneA ? 1 : -1;
  final byPlace = placeOf(a).compareTo(placeOf(b));
  if (starA && byPlace != 0) return byPlace;
  final byPriority = _rank(a) - _rank(b);
  if (byPriority != 0) return byPriority;
  if (byPlace != 0) return byPlace;
  return a.text('createdAt').compareTo(b.text('createdAt'));
}

/// The chosen day's list, and unfinished tasks from before [today].
Json splitTaskList(Iterable<Json> tasks, String selectedDate, String today) {
  final day = stableSorted(
      tasks.where((t) => taskDay(t) == selectedDate), _byListOrder);
  final dayIds = day.map((t) => t['id']).toSet();
  final overdue = stableSorted(
    tasks.where((t) {
      final date = taskDay(t);
      return !dayIds.contains(t['id']) &&
          t['status'] != 'done' &&
          date != null &&
          date.compareTo(today) < 0;
    }),
    (a, b) {
      final byDay = (taskDay(b) ?? '').compareTo(taskDay(a) ?? '');
      return byDay != 0 ? byDay : _byListOrder(a, b);
    },
  );
  return <String, Object?>{'day': day, 'overdue': overdue};
}

/// Checklist progress with Chesty's five states (R-27, R-28).
Json computeChecklistProgress(Iterable<Json> items) {
  final total = items.length;
  final completed =
      items.where((i) => i['status'] == 'Done' || i.flag('completed')).length;
  final percentage = total > 0 ? jsRound(completed / total * 100) : 0;
  final (state, caption) = switch (percentage) {
    0 => (
        1,
        total == 0
            ? 'Add your first task for today'
            : 'Gentle start — pick one small step'
      ),
    < 50 => (2, 'Warming up nicely'),
    < 75 => (3, 'Steady momentum'),
    < 100 => (4, 'Almost there — strong finish'),
    _ => (5, 'All done for today!'),
  };
  return <String, Object?>{
    'total': total,
    'completed': completed,
    'percentage': percentage,
    'label': '$percentage% ($completed of $total tasks)',
    'mascotState': state,
    'mascotCaption': caption,
  };
}

Json dayTaskProgress(Iterable<Json> dayTasks) => computeChecklistProgress(
      dayTasks
          .map((t) => <String, Object?>{'completed': t['status'] == 'done'}),
    );

/// At most three stars on one day; unstarring is always allowed.
bool canStarTask(Iterable<Json> tasks, Json task) =>
    task.flag('isTopThree') ||
    tasks
            .where((t) =>
                t['id'] != task['id'] &&
                t.flag('isTopThree') &&
                taskDay(t) == taskDay(task))
            .length <
        topThreeLimit;

bool isTopPriority(Json item) =>
    item.flag('isTopThree') || _rank(item) <= priorityRank['high']!;

String starredPriority(String priority) =>
    priority == 'very_high' ? 'very_high' : 'high';

/// Where a newly starred task goes: after the day's other stars.
int starPlace(Iterable<Json> tasks, Json task) {
  final places = tasks
      .where((t) =>
          t['id'] != task['id'] &&
          t.flag('isTopThree') &&
          taskDay(t) == taskDay(task))
      .map((t) => t.whole('sortOrder'))
      .toList();
  return places.isNotEmpty && places.every((p) => p > 0)
      ? places.reduce(math.max) + 1
      : 0;
}

/// What to save after [movedId] is dragged inside [ordered]. An unstarred task
/// dropped among another priority takes it.
List<Json> planTaskArrange(List<Json> ordered, String movedId) {
  final at = ordered.indexWhere((t) => t['id'] == movedId);
  if (at < 0) return <Json>[];
  final moved = ordered[at];
  var priority = moved['priority'];
  if (!moved.flag('isTopThree')) {
    final above = at > 0 ? ordered[at - 1] : null;
    final below = at + 1 < ordered.length ? ordered[at + 1] : null;
    if (above != null && _rank(moved) < _rank(above)) {
      priority = above['priority'];
    } else if (below != null && _rank(moved) > _rank(below)) {
      priority = below['priority'];
    }
  }
  return <Json>[
    for (final (index, task) in ordered.indexed)
      if (task.whole('sortOrder') != index + 1 ||
          (task['id'] == movedId && priority != task['priority']))
        <String, Object?>{
          'id': task['id'],
          'sortOrder': index + 1,
          if (task['id'] == movedId && priority != task['priority'])
            'priority': priority,
        },
  ];
}

/// Top-priority plans for one calendar day. A task with a block that day shows
/// once, as the block; imported timetables always show.
Json calendarDay(Iterable<Json> tasks, Iterable<Json> blocks, String date) {
  final starred =
      tasks.where((t) => t.flag('isTopThree')).map((t) => t['id']).toSet();
  final dayBlocks = blocks.where((b) => b['planDate'] == date).toList();
  final planned = dayBlocks.map((b) => b.filled('taskId')).nonNulls.toSet();
  final dayTasks = tasks
      .where((t) =>
          t['scheduledDate'] == date &&
          t['status'] != 'done' &&
          !planned.contains(t['id']))
      .toList();
  final shownBlocks = dayBlocks
      .where((b) =>
          b['source'] == 'ics_import' ||
          _rank(b) <= priorityRank['high']! ||
          starred.contains(b.filled('taskId')))
      .toList();
  final shownTasks = dayTasks.where(isTopPriority).toList();
  return <String, Object?>{
    'blocks': shownBlocks,
    'tasks': shownTasks,
    'hiddenCount': dayBlocks.length -
        shownBlocks.length +
        (dayTasks.length - shownTasks.length),
  };
}

/// "Dec 15 · 1 day ago".
String overdueLabel(String day, String today) {
  final date = parseCalendarDate(day);
  final ago = diffCalendarDays(day, today);
  return '${monthNames[date.month - 1].substring(0, 3)} ${date.day} · '
      '$ago day${ago == 1 ? '' : 's'} ago';
}

int _blockMinutes(Json block) =>
    (block.whole('endMinute') - block.whole('startMinute')).clamp(5, 720);

/// The task a new time plan block adds to the list.
Json taskFromBlock(Json block, String now) {
  final done = block.flag('isCompleted');
  return <String, Object?>{
    'projectId': null,
    'title': block['title'],
    'category': block.filled('category') ?? 'General',
    'priority': block['priority'],
    'status': done ? 'done' : 'not_started',
    'wasStartedBefore': done,
    'isTopThree': false,
    'scheduledDate': block['planDate'],
    'dueDate': block['planDate'],
    'estimatedMinutes': _blockMinutes(block),
    'completedAt': done ? now : null,
    'deferredFromWeek': null,
  };
}

/// What a block edit changes on its task. A task split over several blocks is
/// done only when all of them are, and keeps its own estimate.
Json taskPatchFromBlock(
  Json before,
  Json after,
  Iterable<Json> siblings,
  String now,
) {
  final done = after.flag('isCompleted');
  final doneChanged = done != before.flag('isCompleted');
  return <String, Object?>{
    if (after['title'] != before['title']) 'title': after['title'],
    if (after['priority'] != before['priority']) 'priority': after['priority'],
    if (after['category'] != before['category'])
      'category': after.filled('category') ?? 'General',
    if (siblings.isEmpty && _blockMinutes(after) != _blockMinutes(before))
      'estimatedMinutes': _blockMinutes(after),
    if (doneChanged && !done) ...<String, Object?>{
      'status': 'not_started',
      'completedAt': null,
    },
    if (doneChanged &&
        done &&
        siblings.every((b) => b.flag('isCompleted'))) ...<String, Object?>{
      'status': 'done',
      'completedAt': now,
      'wasStartedBefore': true,
    },
  };
}

/// What a task edit changes on one of its blocks. An unfinished block follows
/// its task to a new day; a task sent to Inbox leaves the block in place.
Json blockPatchFromTask(Json before, Json after, Json block) {
  final done = after['status'] == 'done';
  final day = after.filled('scheduledDate');
  return <String, Object?>{
    if (after['title'] != before['title'])
      'title': takeChars(after.text('title'), 160),
    if (after['priority'] != before['priority']) ...<String, Object?>{
      'priority': after['priority'],
      'color': priorityDotColor[after['priority']],
    },
    if (after['category'] != before['category']) 'category': after['category'],
    if (done != (before['status'] == 'done') &&
        done != block.flag('isCompleted'))
      'isCompleted': done,
    if (day != null &&
        day != before['scheduledDate'] &&
        block['planDate'] == before['scheduledDate'] &&
        !block.flag('isCompleted'))
      'planDate': day,
  };
}
