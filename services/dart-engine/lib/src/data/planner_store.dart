import 'package:chestlist_dart/chestlist_dart.dart';

import '../http/json.dart';
import 'store.dart';
import 'supabase.dart';

const String _clay = '#B85D43';

const Map<String, String> _taskColumns = <String, String>{
  'projectId': 'project_id',
  'title': 'title',
  'category': 'category',
  'priority': 'priority',
  'status': 'status',
  'wasStartedBefore': 'was_started_before',
  'isTopThree': 'is_top_three',
  'scheduledDate': 'scheduled_date',
  'dueDate': 'due_date',
  'estimatedMinutes': 'estimated_minutes',
  'completedAt': 'completed_at',
  'deferredFromWeek': 'deferred_from_week',
  'sortOrder': 'sort_order',
};

const Map<String, String> _blockColumns = <String, String>{
  'planDate': 'plan_date',
  'taskId': 'task_id',
  'title': 'title',
  'lifeArea': 'life_area',
  'category': 'category',
  'priority': 'priority',
  'startMinute': 'start_minute',
  'endMinute': 'end_minute',
  'color': 'color',
  'isCompleted': 'is_completed',
};

const Map<String, String> _projectColumns = <String, String>{
  'title': 'title',
  'lifeArea': 'life_area',
  'color': 'color',
  'targetDate': 'target_date',
  'status': 'status',
  'sortOrder': 'sort_order',
  'goalId': 'goal_id',
};

const Map<String, String> _dayColumns = <String, String>{
  'affirmation': 'affirmation',
  'hydrationTarget': 'hydration_target',
  'hydrationCups': 'hydration_cups',
  'dailyNotes': 'daily_notes',
  'eodWin': 'eod_win',
  'eodGratitude': 'eod_gratitude',
  'eodTomorrowPlan': 'eod_tomorrow_plan',
  'topFocus': 'top_focus',
};

/// Tasks, time blocks, projects, the day plan, routines, meals, groceries,
/// categories, focus sessions and weekly reviews.
class PlannerStore extends Store {
  const PlannerStore(super.db, super.userId, super.now);

  // Tasks ------------------------------------------------------------------

  Where get _liveTasks => <String, Object>{...mine, 'deleted_at': isNull};

  Future<List<Json>> tasks() async => (await db.select(
        'tasks',
        _liveTasks,
        order: 'is_top_three.desc,sort_order.asc,created_at.desc',
      ))
          .map(_task)
          .toList();

  Future<Json> createTask(Json input) async => _task(
        await db.insert('tasks', <String, Object?>{
          'user_id': userId,
          ...toColumns(input, _taskColumns),
        }),
      );

  Future<Json?> updateTask(String id, Json patch) async {
    final rows = await db.update(
      'tasks',
      <String, Object>{..._liveTasks, 'id': id},
      toColumns(patch, _taskColumns),
    );
    return rows.isEmpty ? null : _task(rows.first);
  }

  Future<bool> deleteTask(String id) async => (await db.update(
        'tasks',
        <String, Object>{..._liveTasks, 'id': id},
        <String, Object?>{'deleted_at': nowIso},
      ))
          .isNotEmpty;

  // Time blocks --------------------------------------------------------------

  Future<List<Json>> blocks(String from, String to) async => (await db.select(
        'time_blocks',
        <String, Object>{...mine, 'plan_date': between(from, to)},
        order: 'plan_date.asc,start_minute.asc',
      ))
          .map(_block)
          .toList();

  Future<Json?> block(String id) async {
    final row = await db.find('time_blocks', owned(id));
    return row == null ? null : _block(row);
  }

  Future<List<Json>> taskBlocks(String taskId) async => (await db
          .select('time_blocks', <String, Object>{...mine, 'task_id': taskId}))
      .map(_block)
      .toList();

  Future<Json> createBlock(Json input) async =>
      _block(await db.insert('time_blocks', _newBlock(input)));

  Json _newBlock(Json input) => <String, Object?>{
        'user_id': userId,
        ...toColumns(input, _blockColumns),
        'source': input['source'],
        'external_ics_uid': input['externalIcsUid'],
      };

  Future<Json?> updateBlock(String id, Json patch) async {
    final row =
        await change('time_blocks', id, toColumns(patch, _blockColumns));
    return row == null ? null : _block(row);
  }

  Future<bool> deleteBlock(String id) => remove('time_blocks', id);

  /// Adds imported calendar blocks, leaving out the ones already there.
  Future<({int skipped, List<Json> blocks})> importBlocks(
      List<Json> input) async {
    if (input.isEmpty) return (skipped: 0, blocks: const <Json>[]);
    String key(Json b) => '${b['planDate']}::${b['externalIcsUid']}';
    final dates = input.map((b) => b.text('planDate')).toList()..sort();
    final existing = (await blocks(dates.first, dates.last)).map(key).toSet();
    final fresh = input.where((b) => !existing.contains(key(b))).toList();
    return (
      skipped: input.length - fresh.length,
      blocks: fresh.isEmpty
          ? const <Json>[]
          : (await db.insertAll('time_blocks', fresh.map(_newBlock).toList()))
              .map(_block)
              .toList(),
    );
  }

  // A task and its blocks (ADR-083). The linked side is saved first, so a
  // failure leaves the edited side as it was and can simply be sent again.

  Future<Json?> _withNewTask(
    Json block,
    Future<Json?> Function(String taskId) save,
  ) async {
    final task = await createTask(taskFromBlock(block, nowIso));
    Json? saved;
    try {
      return saved = await save(task.text('id'));
    } finally {
      if (saved == null) {
        await deleteTask(task.text('id'))
            .catchError((Object _) => false, test: (e) => e is Exception);
      }
    }
  }

  Future<Json> createBlockWithTask(Json input) async => (await _withNewTask(
        input,
        (taskId) => createBlock(<String, Object?>{...input, 'taskId': taskId}),
      ))!;

  /// Lists a block as a task too, unless it already has a live one.
  Future<Json?> addBlockToTasks(String blockId) async {
    final found = await block(blockId);
    if (found == null) return null;
    final taskId = found['taskId'];
    if (taskId != null && (await tasks()).any((t) => t['id'] == taskId)) {
      return found;
    }
    return _withNewTask(
      found,
      (id) => updateBlock(blockId, <String, Object?>{'taskId': id}),
    );
  }

  Future<Json?> updateBlockAndTask(String blockId, Json patch) async {
    final before = await block(blockId);
    if (before == null) return null;
    final taskId = before.textOrNull('taskId');
    if (taskId != null && !patch.containsKey('taskId')) {
      final siblings =
          (await taskBlocks(taskId)).where((b) => b['id'] != blockId).toList();
      final taskPatch = taskPatchFromBlock(
        before,
        <String, Object?>{...before, ...patch},
        siblings,
        nowIso,
      );
      if (taskPatch.isNotEmpty) await updateTask(taskId, taskPatch);
    }
    return updateBlock(blockId, patch);
  }

  Future<Json?> updateTaskAndBlocks(String taskId, Json patch) async {
    final linked = await taskBlocks(taskId);
    if (linked.isNotEmpty) {
      final before =
          (await tasks()).where((t) => t['id'] == taskId).firstOrNull;
      if (before == null) return null;
      final after = <String, Object?>{...before, ...patch};
      for (final block in linked) {
        final blockPatch = blockPatchFromTask(before, after, block);
        if (blockPatch.isNotEmpty) {
          await updateBlock(block.text('id'), blockPatch);
        }
      }
    }
    return updateTask(taskId, patch);
  }

  /// The task's blocks stay on the time plan, unlinked.
  Future<bool> deleteTaskKeepBlocks(String taskId) async {
    if (!await deleteTask(taskId)) return false;
    for (final block in await taskBlocks(taskId)) {
      await updateBlock(block.text('id'), <String, Object?>{'taskId': null});
    }
    return true;
  }

  // Projects ----------------------------------------------------------------

  Future<List<Json>> projects() async => (await db.select('projects', mine,
          order: 'sort_order.asc,created_at.desc'))
      .map(_project)
      .toList();

  Future<Json> createProject(Json input) async {
    await _checkGoal(input['goalId']);
    return _project(
      await db.insert('projects', <String, Object?>{
        'user_id': userId,
        ...toColumns(input, _projectColumns),
      }),
    );
  }

  Future<Json?> updateProject(String id, Json patch) async {
    await _checkGoal(patch['goalId']);
    final row = await change('projects', id, toColumns(patch, _projectColumns));
    return row == null ? null : _project(row);
  }

  Future<bool> deleteProject(String id) => remove('projects', id);

  /// A project may only link to the same person's goal (ADR-063).
  Future<void> _checkGoal(Object? goalId) async {
    if (goalId == null) return;
    if (await db.find('life_goals', owned('$goalId'), columns: 'id') == null) {
      throw const ApiError(
          400, 'INVALID_PROJECT_GOAL', 'That goal was not found.');
    }
  }

  // Day plan ----------------------------------------------------------------

  Future<List<Json>> dayPlans(String from, String to) async => (await db.select(
        'daily_plans',
        <String, Object>{...mine, 'plan_date': between(from, to)},
      ))
          .map(_dayPlan)
          .toList();

  Future<Json> dayPlan(String date) async {
    final row = await db
        .find('daily_plans', <String, Object>{...mine, 'plan_date': date});
    if (row != null) return _dayPlan(row);
    return <String, Object?>{
      'id': 'draft-$date',
      'planDate': date,
      'affirmation': '',
      'hydrationTarget': await _waterGoal(),
      'hydrationCups': 0,
      'dailyNotes': '',
      'eodWin': '',
      'eodGratitude': '',
      'eodTomorrowPlan': '',
      'topFocus': '',
      'updatedAt': nowIso,
    };
  }

  /// The goal chosen in first-use setup (ADR-040).
  Future<int> _waterGoal() async {
    try {
      final row = await db.find(
        'profiles',
        <String, Object>{'id': userId},
        columns: 'water_goal_cups',
      );
      return normalizeWaterGoal(row?['water_goal_cups']);
    } on DbError {
      return normalizeWaterGoal(null);
    }
  }

  Future<Json> saveDayPlan(String date, Json patch) async {
    final merged = <String, Object?>{...await dayPlan(date), ...patch};
    return _dayPlan(
      await db.upsert(
        'daily_plans',
        <String, Object?>{
          'user_id': userId,
          'plan_date': date,
          ...toColumns(merged, _dayColumns),
          'updated_at': nowIso,
        },
        onConflict: 'user_id,plan_date',
      ),
    );
  }

  Json _dayPlan(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'planDate': '${row['plan_date']}',
        'affirmation': row.text('affirmation'),
        'hydrationTarget': _orDefault(row.whole('hydration_target'), 8),
        'hydrationCups': row.whole('hydration_cups'),
        'dailyNotes': row.text('daily_notes'),
        'eodWin': row.text('eod_win'),
        'eodGratitude': row.text('eod_gratitude'),
        'eodTomorrowPlan': row.text('eod_tomorrow_plan'),
        'topFocus': row.text('top_focus'),
        'updatedAt':
            row.filled('updated_at') ?? row.filled('created_at') ?? nowIso,
      };

  // Meals and groceries (ADR-063) ---------------------------------------------

  Future<List<Json>> meals(String from, String to) async => (await db.select(
        'meal_plans',
        <String, Object>{...mine, 'meal_date': between(from, to)},
        order: 'meal_date.asc',
      ))
          .map(_meal)
          .toList();

  /// An empty title clears the slot.
  Future<Json?> setMeal(String date, String slot, String title) async {
    if (title.isEmpty) {
      await db.delete(
        'meal_plans',
        <String, Object>{...mine, 'meal_date': date, 'slot': slot},
      );
      return null;
    }
    return _meal(
      await db.upsert(
        'meal_plans',
        <String, Object?>{
          'user_id': userId,
          'meal_date': date,
          'slot': slot,
          'title': title,
          'updated_at': nowIso,
        },
        onConflict: 'user_id,meal_date,slot',
      ),
    );
  }

  Future<List<Json>> groceries() async =>
      (await db.select('grocery_items', mine,
              order: 'sort_order.asc,created_at.asc'))
          .map(_grocery)
          .toList();

  Future<Json> addGrocery(Json input) async => _grocery(
        await db.insert('grocery_items', <String, Object?>{
          'user_id': userId,
          'name': input['name'],
          'price_centavos': input['priceCentavos'],
          'sort_order': await db.count('grocery_items', mine),
        }),
      );

  Future<Json?> updateGrocery(String id, Json patch) async {
    final row = await change(
      'grocery_items',
      id,
      toColumns(patch, const <String, String>{
        'name': 'name',
        'priceCentavos': 'price_centavos',
        'bought': 'bought',
      }),
    );
    return row == null ? null : _grocery(row);
  }

  Future<bool> deleteGrocery(String id) => remove('grocery_items', id);

  Future<int> clearBought() =>
      db.delete('grocery_items', <String, Object>{...mine, 'bought': true});

  // Routines (ADR-056) ---------------------------------------------------------

  Future<List<Json>> routines(String date) async {
    const order = 'sort_order.asc,created_at.asc';
    final [routineRows, stepRows, checkRows] =
        await Future.wait(<Future<List<Json>>>[
      db.select('routines', mine, order: order),
      db.select('routine_items', mine, order: order),
      db.select(
        'routine_item_checks',
        <String, Object>{...mine, 'check_date': date},
        columns: 'item_id',
      ),
    ]);
    final done = <Object?>{for (final row in checkRows) row['item_id']};
    return <Json>[
      for (final row in routineRows)
        _routine(row, <Json>[
          for (final step in stepRows)
            if (step['routine_id'] == row['id'])
              <String, Object?>{
                'id': '${step['id']}',
                'title': '${step['title']}',
                'sortOrder': step.whole('sort_order'),
                'done': done.contains(step['id']),
              },
        ]),
    ];
  }

  /// Everyone starts with a morning and a night routine.
  Future<List<Json>> seedRoutines(String date) async {
    await db.insertAll('routines', <Json>[
      <String, Object?>{
        'user_id': userId,
        'name': 'Morning routine',
        'icon': 'sun',
        'sort_order': 0,
      },
      <String, Object?>{
        'user_id': userId,
        'name': 'Night routine',
        'icon': 'moon',
        'sort_order': 1,
      },
    ]);
    return routines(date);
  }

  Future<Json> createRoutine(Json input) async => _routine(
        await db.insert('routines', <String, Object?>{
          'user_id': userId,
          'name': input['name'],
          'icon': input['icon'],
          'sort_order': await db.count('routines', mine),
        }),
        const <Json>[],
      );

  Future<bool> updateRoutine(String id, Json patch) async =>
      await change('routines', id, patch) != null;

  Future<bool> deleteRoutine(String id) => remove('routines', id);

  Future<bool> addStep(String routineId, String title) async {
    if (await db.find('routines', owned(routineId), columns: 'id') == null) {
      return false;
    }
    await db.insert('routine_items', <String, Object?>{
      'user_id': userId,
      'routine_id': routineId,
      'title': title,
      'sort_order': await db.count(
        'routine_items',
        <String, Object>{...mine, 'routine_id': routineId},
      ),
    });
    return true;
  }

  Future<bool> renameStep(String id, String title) async =>
      await change('routine_items', id, <String, Object?>{'title': title}) !=
      null;

  Future<bool> deleteStep(String id) => remove('routine_items', id);

  Future<bool> checkStep(String id, String date, {required bool done}) async {
    if (await db.find('routine_items', owned(id), columns: 'id') == null) {
      return false;
    }
    if (done) {
      await db.upsert(
        'routine_item_checks',
        <String, Object?>{'user_id': userId, 'item_id': id, 'check_date': date},
        onConflict: 'item_id,check_date',
      );
    } else {
      await db.delete(
        'routine_item_checks',
        <String, Object>{...mine, 'item_id': id, 'check_date': date},
      );
    }
    return true;
  }

  // Categories (ADR-048) -------------------------------------------------------

  Future<List<Json>> categories() async => (await db.select(
        'activity_categories',
        mine,
        order: 'sort_order.asc,created_at.asc',
      ))
          .map(_category)
          .toList();

  Future<List<Json>> seedCategories() async {
    final rows = <Json>[
      for (final (i, (name, color, lifeArea))
          in defaultActivityCategories.indexed)
        _categoryRow(
          <String, Object?>{'name': name, 'color': color, 'lifeArea': lifeArea},
          i,
        ),
    ];
    try {
      await db.insertAll('activity_categories', rows);
    } on DbError catch (error) {
      // A request at the same moment added them first.
      if (!error.isDuplicate) rethrow;
    }
    return categories();
  }

  Future<Json> createCategory(Json input) async => _category(
        await db.insert(
          'activity_categories',
          _categoryRow(input, (await categories()).length),
        ),
      );

  Json _categoryRow(Json input, int place) => <String, Object?>{
        'user_id': userId,
        'name': input['name'],
        'color': input['color'],
        'life_area': input['lifeArea'],
        'sort_order': place,
      };

  Future<Json?> updateCategory(String id, Json patch) async {
    final before =
        await db.find('activity_categories', owned(id), columns: 'name');
    if (before == null) return null;
    final row = await change(
      'activity_categories',
      id,
      toColumns(patch, const <String, String>{
        'name': 'name',
        'color': 'color',
        'lifeArea': 'life_area',
        'isArchived': 'is_archived',
        'sortOrder': 'sort_order',
      }),
    );
    if (row == null) return null;
    final oldName = before.text('name');
    final newName = patch['name'];
    // The new name follows every item that used the old one.
    if (newName != null && newName != oldName) {
      for (final table in const <String>['tasks', 'habits', 'time_blocks']) {
        await db.update(
          table,
          <String, Object>{...mine, 'category': oldName},
          <String, Object?>{'category': newName},
        );
      }
    }
    return _category(row);
  }

  // Focus sessions ---------------------------------------------------------------

  Future<List<Json>> focusSessions(String date) async => (await db.select(
        'focus_sessions',
        <String, Object>{...mine, 'session_date': date},
        order: 'created_at.desc',
      ))
          .map(_focus)
          .toList();

  Future<List<Json>> focusSessionsBetween(String from, String to) async =>
      (await db.select(
        'focus_sessions',
        <String, Object>{...mine, 'session_date': between(from, to)},
        order: 'session_date.asc',
      ))
          .map(_focus)
          .toList();

  Future<Json> createFocusSession(Json input) async => _focus(
        await db.insert('focus_sessions', <String, Object?>{
          'user_id': userId,
          'session_date': input['sessionDate'],
          'time_block_id': input['timeBlockId'],
          'task_id': input['taskId'],
          'label': input['label'],
          'category': input['category'],
          'duration_seconds': input['durationSeconds'],
          'started_at': input['startedAt'],
          'ended_at': input['endedAt'],
        }),
      );

  Future<bool> deleteFocusSession(String id) => remove('focus_sessions', id);

  Json _focus(Json row) {
    final created = row.filled('created_at') ?? nowIso;
    return <String, Object?>{
      'id': '${row['id']}',
      'sessionDate': '${row['session_date']}',
      'timeBlockId': row.filled('time_block_id'),
      'taskId': row.filled('task_id'),
      'label': row.filled('label') ?? 'Focus block',
      'category':
          focusCategories.contains(row['category']) ? row['category'] : null,
      'durationSeconds': row.whole('duration_seconds'),
      'startedAt': row.filled('started_at') ?? created,
      'endedAt': row.filled('ended_at') ?? created,
    };
  }

  // Weekly reviews -----------------------------------------------------------------

  Future<Json?> review(String weekStart) async {
    final row = await db.find(
        'weekly_reviews', <String, Object>{...mine, 'week_start': weekStart});
    return row == null ? null : _review(row);
  }

  Future<List<Json>> reviews(int limit) async => (await db.select(
        'weekly_reviews',
        mine,
        order: 'week_start.desc',
        limit: limit,
      ))
          .map(_review)
          .toList();

  Future<Json> saveReview(Json review) async => _review(
        await db.upsert(
          'weekly_reviews',
          <String, Object?>{
            'user_id': userId,
            'week_start': review['weekStart'],
            'reset_date': review['resetDate'],
            'status': 'completed',
            'tasks_completed_count': review['tasksCompletedCount'],
            'tasks_unaccomplished_count': review['tasksUnaccomplishedCount'],
            'unaccomplished_items': review['unaccomplishedItems'],
            'habit_completion_pct': review['habitCompletionPct'],
            'avg_sleep_minutes': review['avgSleepMinutes'],
            'top_mood': review['topMood'],
            'total_spent_centavos': review['totalSpentCentavos'],
            'closing_balance_centavos': review['closingBalanceCentavos'],
            'next_week_focus': review['nextWeekFocus'],
            'reflection_note': review['reflectionNote'],
            'completed_at': nowIso,
          },
          onConflict: 'user_id,week_start',
        ),
      );
}

int _orDefault(int value, int fallback) => value == 0 ? fallback : value;

Json _task(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'projectId': row.filled('project_id'),
      'title': '${row['title']}',
      'category': row.filled('category') ?? 'General',
      'priority': row['priority'] ?? 'medium',
      'status': row['status'] ?? 'not_started',
      'wasStartedBefore': row.flag('was_started_before'),
      'isTopThree': row.flag('is_top_three'),
      'scheduledDate': row.filled('scheduled_date'),
      'dueDate': row.filled('due_date'),
      'estimatedMinutes': row.numOrNull('estimated_minutes'),
      'completedAt': row.filled('completed_at'),
      'deferredFromWeek': row.filled('deferred_from_week'),
      'sortOrder': row.whole('sort_order'),
      'createdAt': '${row['created_at']}',
    };

Json _block(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'planDate': '${row['plan_date']}',
      'taskId': row.filled('task_id'),
      'title': '${row['title']}',
      'lifeArea': row['life_area'],
      'category': row.filled('category'),
      'priority': row['priority'] ?? 'medium',
      'startMinute': row.whole('start_minute'),
      'endMinute': row.whole('end_minute'),
      'color': row.filled('color') ?? _clay,
      'source': row['source'] ?? 'manual',
      'externalIcsUid': row.filled('external_ics_uid'),
      'isCompleted': row.flag('is_completed'),
    };

Json _project(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'title': '${row['title']}',
      'lifeArea': row['life_area'] ?? 'growth',
      'color': row.filled('color') ?? _clay,
      'targetDate': row.filled('target_date'),
      'status': row['status'] ?? 'active',
      'sortOrder': row.whole('sort_order'),
      'createdAt': '${row['created_at']}',
      'goalId': row.filled('goal_id'),
    };

Json _meal(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'date': '${row['meal_date']}',
      'slot': '${row['slot']}',
      'title': '${row['title']}',
    };

Json _grocery(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'name': '${row['name']}',
      'priceCentavos': row.whole('price_centavos'),
      'bought': row.flag('bought'),
      'sortOrder': row.whole('sort_order'),
    };

Json _routine(Json row, List<Json> items) => <String, Object?>{
      'id': '${row['id']}',
      'name': '${row['name']}',
      'icon': '${row['icon']}',
      'sortOrder': row.whole('sort_order'),
      'items': items,
    };

Json _category(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'name': '${row['name']}',
      'color': isCategoryColor(row['color']) ? row['color'] : 'stone',
      'lifeArea': row['life_area'],
      'sortOrder': row.whole('sort_order'),
      'isArchived': row.flag('is_archived'),
    };

Json _review(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'weekStart': '${row['week_start']}',
      'resetDate': '${row['reset_date']}',
      'status': row['status'] ?? 'open',
      'tasksCompletedCount': row.whole('tasks_completed_count'),
      'tasksUnaccomplishedCount': row.whole('tasks_unaccomplished_count'),
      'unaccomplishedItems': row.rows('unaccomplished_items'),
      'habitCompletionPct': row.numOrNull('habit_completion_pct') ?? 0,
      'avgSleepMinutes': row.numOrNull('avg_sleep_minutes'),
      'topMood': row.filled('top_mood'),
      'totalSpentCentavos': row.whole('total_spent_centavos'),
      'closingBalanceCentavos': row.whole('closing_balance_centavos'),
      'nextWeekFocus': row.text('next_week_focus'),
      'reflectionNote': row.text('reflection_note'),
      'completedAt': row.filled('completed_at'),
    };
