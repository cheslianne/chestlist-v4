library;

import 'js_compat.dart';
import 'tasks.dart';

/// Notes and end of day (ADR-092): what counts as saved, and where tomorrow's
/// first thing goes.

const List<String> dayNoteFields = <String>[
  'dailyNotes',
  'eodWin',
  'eodGratitude',
  'eodTomorrowPlan',
];

/// How many days back earlier notes are listed.
const int pastNotesDays = 30;
const int _maxTaskTitle = 220;

bool hasDayNotes(Json notes) =>
    dayNoteFields.any((field) => notes.text(field).trim().isNotEmpty);

/// Days before [date] with something written, newest first, without the rest
/// of the daily plan.
List<Json> pastDayNotes(Iterable<Json> plans, String date) => <Json>[
      for (final plan in stableSorted(
        plans.where(
          (p) => p.text('planDate').compareTo(date) < 0 && hasDayNotes(p),
        ),
        (a, b) => b.text('planDate').compareTo(a.text('planDate')),
      ))
        <String, Object?>{
          'planDate': plan['planDate'],
          for (final field in dayNoteFields) field: plan[field],
        },
    ];

/// "First thing tomorrow" as a task title: one line that fits a task.
String firstThingTitle(String text) =>
    takeChars(collapseSpaces(text), _maxTaskTitle).trim();

/// The task on [day] that holds this first thing, if there is one.
Json? findFirstThingTask(Iterable<Json> tasks, String day, String text) {
  final title = firstThingTitle(text).toLowerCase();
  if (title.isEmpty) return null;
  return tasks
      .where(
        (t) =>
            taskDay(t) == day && t.text('title').trim().toLowerCase() == title,
      )
      .firstOrNull;
}

/// What to do with the next day's tasks after saving: `none`, `create` or
/// `rename`. The same text never makes a second task, and rewording renames the
/// open task made earlier. Clearing the text leaves the task alone.
Json planFirstThing(
  Iterable<Json> tasks,
  String day,
  String previous,
  String next,
) {
  final title = firstThingTitle(next);
  if (title.isEmpty || findFirstThingTask(tasks, day, next) != null) {
    return const <String, Object?>{'kind': 'none'};
  }
  final earlier = findFirstThingTask(tasks, day, previous);
  return earlier != null && earlier['status'] != 'done'
      ? <String, Object?>{
          'kind': 'rename',
          'taskId': earlier['id'],
          'title': title,
        }
      : <String, Object?>{'kind': 'create', 'title': title};
}
