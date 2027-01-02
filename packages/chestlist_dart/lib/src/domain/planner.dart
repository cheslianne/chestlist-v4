library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Planner queues, priorities, projects and the Sunday Reset snapshot
/// (R-38, R-39, ADR-014, ADR-022).

const List<String> lifeAreas = <String>[
  'finances',
  'career',
  'growth',
  'health',
  'relationships',
  'home',
];

const Map<String, int> priorityRank = <String, int>{
  'very_high': 0,
  'high': 1,
  'medium': 2,
  'low': 3,
};

/// Fixed block colours, stored on calendar blocks.
const Map<String, String> priorityDotColor = <String, String>{
  'very_high': '#A93829',
  'high': '#B85D43',
  'medium': '#2C5E5A',
  'low': '#6C5D57',
};

const Map<String, ({String label, String color})> lifeAreaMeta =
    <String, ({String label, String color})>{
  'finances': (label: 'Finances', color: '#2C5E5A'),
  'career': (label: 'Career & Study', color: '#B85D43'),
  'growth': (label: 'Growth', color: '#6D8C54'),
  'health': (label: 'Health', color: '#C26D1F'),
  'relationships': (label: 'Relationships', color: '#C45B76'),
  'home': (label: 'Home & Calm', color: '#4A322D'),
};

/// Minutes since midnight as "9:00 AM".
String formatMinuteOfDay(num minute) {
  final safe = jsRound(minute).clamp(0, 1440) % 1440;
  final hour = safe ~/ 60;
  return '${hour % 12 == 0 ? 12 : hour % 12}:${pad2(safe % 60)} ${hour >= 12 ? 'PM' : 'AM'}';
}

int _byTime(Json a, Json b) {
  final start = a.whole('startMinute').compareTo(b.whole('startMinute'));
  return start != 0
      ? start
      : a.whole('endMinute').compareTo(b.whole('endMinute'));
}

List<Json> sortTimeBlocks(Iterable<Json> blocks) =>
    stableSorted(blocks, _byTime);

Json bucketTasksByPriority(Iterable<Json> tasks) {
  final buckets = <String, List<Json>>{
    for (final priority in priorityRank.keys) priority: <Json>[],
  };
  for (final task in tasks) {
    if (task['status'] != 'done') buckets[task['priority']]?.add(task);
  }
  return buckets;
}

Json categorizeSmartQueues(Iterable<Json> tasks, String today) {
  final yesterday = addCalendarDays(today, -1);
  final queues = <String, List<Json>>{
    for (final name in const <String>[
      'today',
      'yesterday',
      'overdue',
      'inbox',
      'upcoming',
      'completed',
    ])
      name: <Json>[],
  };
  for (final task in tasks) {
    final day = task.filled('scheduledDate') ?? task.filled('dueDate');
    if (task['status'] == 'done') {
      queues['completed']!.add(task);
    } else if (day == null) {
      queues['inbox']!.add(task);
    } else if (day == today) {
      queues['today']!.add(task);
    } else if (day.compareTo(today) < 0) {
      if (day == yesterday) queues['yesterday']!.add(task);
      queues['overdue']!.add(task);
    } else {
      queues['upcoming']!.add(task);
    }
  }
  return queues;
}

/// Tasks finished in the week, and open tasks planned up to its end (R-39).
({List<Json> completed, List<Json> unaccomplished})
    detectUnaccomplishedWeekTasks(
  Iterable<Json> tasks,
  String weekStart,
  String weekEnd,
) {
  bool inWeek(String? day) =>
      day != null &&
      day.compareTo(weekStart) >= 0 &&
      day.compareTo(weekEnd) <= 0;
  final completed = <Json>[];
  final unaccomplished = <Json>[];
  for (final task in tasks) {
    final anchor = task.filled('scheduledDate') ?? task.filled('dueDate');
    if (task['status'] == 'done') {
      final doneAt = DateTime.tryParse(task.text('completedAt'));
      if (inWeek(doneAt == null ? null : manilaDateOf(doneAt)) ||
          inWeek(anchor)) {
        completed.add(task);
      }
    } else if (anchor != null && anchor.compareTo(weekEnd) <= 0) {
      unaccomplished.add(task);
    }
  }
  return (completed: completed, unaccomplished: unaccomplished);
}

/// The fixed Sunday Reset record. Every open task keeps a disposition.
Json buildWeeklyReviewSnapshot({
  required String referenceDate,
  required int completedCount,
  required Iterable<Json> unaccomplishedTasks,
  required Json dispositions,
  String defaultDisposition = 'moved_next_week',
}) {
  final week = getManilaWeekBounds(referenceDate);
  final items = <Json>[
    for (final task in unaccomplishedTasks)
      <String, Object?>{
        'taskId': task['id'],
        'title': task['title'],
        'priority': task['priority'],
        'scheduledDate': task['scheduledDate'],
        'dueDate': task['dueDate'],
        'disposition': dispositions[task['id']] ?? defaultDisposition,
      },
  ];
  return <String, Object?>{
    'weekStart': week.weekStart,
    'resetDate': week.weekEnd,
    'nextWeekStart': addCalendarDays(week.weekEnd, 1),
    'tasksCompletedCount': math.max(0, completedCount),
    'tasksUnaccomplishedCount': items.length,
    'unaccomplishedItems': items,
  };
}

Json computeProjectProgress(Json project, Iterable<Json> tasks, String today) {
  final linked = tasks.where((t) => t['projectId'] == project['id']).toList();
  final done = linked.where((t) => t['status'] == 'done').length;
  final target = project.filled('targetDate');
  return <String, Object?>{
    'totalTasks': linked.length,
    'doneTasks': done,
    'remainingTasks': linked.length - done,
    'percent': linked.isEmpty ? 0 : jsRound(done / linked.length * 100),
    'daysLeft': target == null ? null : diffCalendarDays(today, target),
  };
}

/// Read-only debt and savings dates for the Planner calendar (ADR-022).
List<Json> buildQuietFinanceMarkers({
  required Iterable<Json> debts,
  required Iterable<Json> savingsGoals,
}) {
  Json marker(
    String prefix,
    Json row,
    String dateKey,
    String kind,
    String title,
    String subtitle,
    String tab,
  ) =>
      <String, Object?>{
        'id': '$prefix-${row['id']}',
        'date': row[dateKey],
        'kind': kind,
        'title': title,
        'subtitle': subtitle,
        'amountCentavos': row['remainingCentavos'],
        'targetSpace': 'finances',
        'targetSubTab': tab,
      };
  return stableSorted(<Json>[
    for (final debt in debts)
      if (!debt.flag('isArchived') &&
          debt['status'] != 'paid' &&
          debt.whole('remainingCentavos') > 0 &&
          debt.filled('dueDate') != null)
        marker('debt', debt, 'dueDate', 'debt_due', '${debt['title']} due',
            'Debt reminder', 'debt'),
    for (final goal in savingsGoals)
      if (!goal.flag('isCompleted') &&
          goal.whole('remainingCentavos') > 0 &&
          goal.filled('deadline') != null)
        marker('goal', goal, 'deadline', 'savings_deadline',
            '${goal['title']} target', 'Alkansya deadline', 'savings'),
  ], (a, b) => a.text('date').compareTo(b.text('date')));
}
