library;

import 'js_compat.dart';
import 'planner.dart';

/// Goals, sub-goals and the six Areas of Life compass.

const List<String> compassDimensions = <String>[
  'current_reality',
  'ideal_vision',
  'non_negotiable',
  'challenge',
  'opportunity',
];

/// Progress from sub-goals, or from the status when there are none.
Json computeGoalProgress(Json goal, Iterable<Json> subgoals) {
  final total = subgoals.length;
  if (total == 0) {
    return <String, Object?>{
      'doneCount': 0,
      'totalCount': 0,
      'percentage': switch (goal['status']) {
        'achieved' => 100,
        'in_progress' => 50,
        _ => 0,
      },
      'suggestedStatus': goal['status'],
    };
  }
  final done = subgoals.where((s) => s.flag('completed')).length;
  return <String, Object?>{
    'doneCount': done,
    'totalCount': total,
    'percentage': jsRound(done / total * 100),
    'suggestedStatus': done == total
        ? 'achieved'
        : done > 0
            ? 'in_progress'
            : 'not_started',
  };
}

int _withStatus(Iterable<Json> goals, String status) =>
    goals.where((g) => g['status'] == status).length;

List<Json> computeSixAreaGoalSummary(
        Iterable<Json> goals, Iterable<Json> subgoals) =>
    <Json>[
      for (final area in lifeAreas)
        _areaSummary(
          area,
          goals.where((g) => g['lifeArea'] == area).toList(),
          subgoals,
        ),
    ];

Json _areaSummary(String area, List<Json> goals, Iterable<Json> subgoals) {
  final percentSum = goals.fold(
    0,
    (sum, goal) =>
        sum +
        computeGoalProgress(
                goal, subgoals.where((s) => s['goalId'] == goal['id']))
            .whole('percentage'),
  );
  return <String, Object?>{
    'lifeArea': area,
    'label': lifeAreaMeta[area]!.label,
    'color': lifeAreaMeta[area]!.color,
    'totalGoals': goals.length,
    'achievedGoals': _withStatus(goals, 'achieved'),
    'inProgressGoals': _withStatus(goals, 'in_progress'),
    'notStartedGoals': _withStatus(goals, 'not_started'),
    'progressPct': goals.isEmpty ? 0 : jsRound(percentSum / goals.length),
  };
}

Json computeYearGoalDonut(Iterable<Json> goals) {
  final total = goals.length;
  final achieved = _withStatus(goals, 'achieved');
  final inProgress = _withStatus(goals, 'in_progress');
  final notStarted = _withStatus(goals, 'not_started');
  int percent(int count) => total == 0 ? 0 : jsRound(count / total * 100);
  return <String, Object?>{
    'total': total,
    'achieved': achieved,
    'inProgress': inProgress,
    'notStarted': notStarted,
    'achievedPct': percent(achieved),
    'inProgressPct': percent(inProgress),
    'notStartedPct': percent(notStarted),
  };
}
