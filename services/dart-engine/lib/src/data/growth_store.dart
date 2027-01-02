import 'package:chestlist_dart/chestlist_dart.dart';

import '../http/json.dart';
import '../security/crypto.dart';
import 'store.dart';
import 'supabase.dart';

const String _photoBucket = 'memories';

const Map<String, String> _habitColumns = <String, String>{
  'title': 'title',
  'cadence': 'cadence',
  'weeklyGoalCount': 'weekly_goal_count',
  'daysOfWeek': 'days_of_week',
  'lifeArea': 'life_area',
  'category': 'category',
  'icon': 'icon',
  'color': 'color',
  'isArchived': 'is_archived',
  'sortOrder': 'sort_order',
};

const Map<String, String> _learningColumns = <String, String>{
  'learnings': 'learnings',
  'habitReflection': 'habit_reflection',
  'moodReflection': 'mood_reflection',
  'reminders': 'reminders',
};

const Map<String, String> _compassColumns = <String, String>{
  'lifeArea': 'life_area',
  'dimension': 'dimension',
  'title': 'title',
  'description': 'description',
  'icon': 'icon',
};

const Map<String, String> _goalColumns = <String, String>{
  'title': 'title',
  'lifeArea': 'life_area',
  'year': 'year',
  'month': 'month',
  'status': 'status',
  'targetDate': 'target_date',
};

const Map<String, String> _visionColumns = <String, String>{
  'wordOfYear': 'word_of_year',
  'yearlyFocus': 'yearly_focus',
  'bigVision': 'big_vision',
  'nonNegotiables': 'non_negotiables',
  'gratitudeIntentions': 'gratitude_intentions',
};

List<String> _texts(Object? value) =>
    value is List ? value.whereType<String>().toList() : <String>[];

/// Habits, goals, the Life Compass and the vision board.
class GrowthStore extends Store {
  const GrowthStore(super.db, super.userId, super.now);

  // Habits ---------------------------------------------------------------------

  Future<List<Json>> habits({bool archived = true}) async => (await db.select(
        'habits',
        <String, Object>{...mine, if (!archived) 'is_archived': false},
        order: 'sort_order.asc,created_at.asc',
      ))
          .map(_habit)
          .toList();

  Future<Json> createHabit(Json input) async => _habit(
        await db.insert('habits', <String, Object?>{
          'user_id': userId,
          ...toColumns(input, _habitColumns),
          'sort_order': await db.count('habits', mine),
        }),
      );

  Future<Json?> updateHabit(String id, Json patch) async {
    final row = await change('habits', id, toColumns(patch, _habitColumns));
    return row == null ? null : _habit(row);
  }

  Future<bool> deleteHabit(String id) => remove('habits', id);

  Json _habit(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'title': '${row['title']}',
        'cadence': row['cadence'] ?? 'daily',
        'weeklyGoalCount': row.numOrNull('weekly_goal_count') ?? 5,
        'daysOfWeek': normalizeDaysOfWeek(row['days_of_week']),
        'lifeArea': row['life_area'] ?? 'growth',
        'category': row.filled('category'),
        'icon': row.filled('icon') ?? 'sprout',
        'color': row.filled('color') ?? '#6D8C54',
        'isArchived': row.flag('is_archived'),
        'sortOrder': row.whole('sort_order'),
        'createdAt': '${row['created_at']}',
      };

  /// Oldest first. A busy year has more rows than one answer may hold.
  Future<List<Json>> habitLogs(String from, String to) async =>
      (await db.selectAll(
        'habit_logs',
        <String, Object>{...mine, 'log_date': between(from, to)},
        order: 'log_date.asc,id.asc',
      ))
          .map(_habitLog)
          .toList();

  Future<Json> tickHabit(String habitId, String date, Json input) async =>
      _habitLog(
        await db.upsert(
          'habit_logs',
          <String, Object?>{
            'user_id': userId,
            'habit_id': habitId,
            'log_date': date,
            'completed': input['completed'],
            'duration_minutes': input['durationMinutes'],
            'note': input.text('note'),
          },
          onConflict: 'habit_id,log_date',
        ),
      );

  Json _habitLog(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'habitId': '${row['habit_id']}',
        'logDate': '${row['log_date']}',
        'completed': row.flag('completed'),
        'durationMinutes': row.numOrNull('duration_minutes'),
        'note': row.text('note'),
        'createdAt': '${row['created_at']}',
      };

  Future<Json> learning(int year, int month) async {
    final row = await db.find(
      'monthly_learnings',
      <String, Object>{...mine, 'year': year, 'month': month},
    );
    return row == null
        ? <String, Object?>{
            'id': 'draft-learning-$year-$month',
            'year': year,
            'month': month,
            'learnings': <String>[],
            'habitReflection': '',
            'moodReflection': '',
            'reminders': <String>[],
            'updatedAt': nowIso,
          }
        : _learning(row);
  }

  Future<Json> saveLearning(int year, int month, Json patch) async => _learning(
        await db.upsert(
          'monthly_learnings',
          <String, Object?>{
            'user_id': userId,
            'year': year,
            'month': month,
            ...toColumns(
              <String, Object?>{...await learning(year, month), ...patch},
              _learningColumns,
            ),
            'updated_at': nowIso,
          },
          onConflict: 'user_id,year,month',
        ),
      );

  Json _learning(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'year': row.whole('year'),
        'month': row.whole('month'),
        'learnings': _texts(row['learnings']),
        'habitReflection': row.text('habit_reflection'),
        'moodReflection': row.text('mood_reflection'),
        'reminders': _texts(row['reminders']),
        'updatedAt': '${row['updated_at']}',
      };

  // Life Compass -----------------------------------------------------------------

  Future<List<Json>> compassItems() async => (await db.select(
        'life_compass_items',
        mine,
        order: 'sort_order.asc,created_at.desc',
      ))
          .map(_compassItem)
          .toList();

  Future<Json> createCompassItem(Json input) async => _compassItem(
        await db.insert('life_compass_items', <String, Object?>{
          'user_id': userId,
          ...toColumns(input, _compassColumns),
        }),
      );

  Future<Json?> updateCompassItem(String id, Json patch) async {
    final row = await change('life_compass_items', id, <String, Object?>{
      'updated_at': nowIso,
      ...toColumns(patch, _compassColumns),
    });
    return row == null ? null : _compassItem(row);
  }

  Future<bool> deleteCompassItem(String id) => remove('life_compass_items', id);

  Json _compassItem(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'lifeArea': row['life_area'] ?? 'growth',
        'dimension': row['dimension'] ?? 'current_reality',
        'title': '${row['title']}',
        'description': row.text('description'),
        'icon': row.filled('icon') ?? 'compass',
        'sortOrder': row.whole('sort_order'),
        'createdAt': '${row['created_at']}',
        'updatedAt': row.filled('updated_at') ?? '${row['created_at']}',
      };

  // Goals --------------------------------------------------------------------------

  Future<List<Json>> goals([int? year]) async {
    final (goalRows, stepRows) = await (
      db.select(
        'life_goals',
        <String, Object>{...mine, if (year != null) 'year': year},
        order: 'created_at.desc',
      ),
      db.select('life_subgoals', mine, order: 'sort_order.asc'),
    ).wait;
    return <Json>[
      for (final row in goalRows)
        _goal(row, stepRows.where((step) => step['goal_id'] == row['id'])),
    ];
  }

  Future<Json> createGoal(Json input) async => _goal(
        await db.insert('life_goals', <String, Object?>{
          'user_id': userId,
          ...toColumns(input, _goalColumns),
        }),
        const <Json>[],
      );

  Future<Json?> updateGoal(String id, Json patch) async {
    final row = await change('life_goals', id, toColumns(patch, _goalColumns));
    if (row == null) return null;
    return _goal(
      row,
      await db.select(
        'life_subgoals',
        <String, Object>{...mine, 'goal_id': id},
        order: 'sort_order.asc',
      ),
    );
  }

  Future<bool> deleteGoal(String id) => remove('life_goals', id);

  Json _goal(Json row, Iterable<Json> steps) => <String, Object?>{
        'id': '${row['id']}',
        'title': '${row['title']}',
        'lifeArea': row['life_area'] ?? 'growth',
        'year': row.whole('year'),
        'month': row.numOrNull('month'),
        'status': row['status'] ?? 'not_started',
        'targetDate': row.filled('target_date'),
        'createdAt': '${row['created_at']}',
        'subgoals': steps.map(_subgoal).toList(),
      };

  /// Null when the goal is not this person's.
  Future<Json?> createSubgoal(String goalId, String title) async {
    if (await db.find('life_goals', owned(goalId), columns: 'id') == null) {
      return null;
    }
    return _subgoal(
      await db.insert('life_subgoals', <String, Object?>{
        'user_id': userId,
        'goal_id': goalId,
        'title': title,
        'completed': false,
      }),
    );
  }

  Future<Json?> updateSubgoal(String id, Json patch) async {
    final row = await change('life_subgoals', id, patch);
    return row == null ? null : _subgoal(row);
  }

  Future<bool> deleteSubgoal(String id) => remove('life_subgoals', id);

  Json _subgoal(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'goalId': '${row['goal_id']}',
        'title': '${row['title']}',
        'completed': row.flag('completed'),
        'sortOrder': row.whole('sort_order'),
        'createdAt': '${row['created_at']}',
      };

  // Vision board ---------------------------------------------------------------------

  Future<Json?> _visionRow(int year) =>
      db.find('vision_board_years', <String, Object>{...mine, 'year': year});

  Future<Json> vision(int year) async => _vision(year, await _visionRow(year));

  Future<Json> saveVision(int year, Json patch) async => _saveVision(
      year, await _visionRow(year), toColumns(patch, _visionColumns));

  Future<Json> _saveVision(int year, Json? saved, Json changes) async =>
      _vision(
        year,
        await db.upsert(
          'vision_board_years',
          <String, Object?>{
            'user_id': userId,
            'year': year,
            'word_of_year': saved?.text('word_of_year') ?? '',
            'yearly_focus': saved?.text('yearly_focus') ?? '',
            for (final key in const <String>[
              'big_vision',
              'non_negotiables',
              'gratitude_intentions',
            ])
              key: _texts(saved?[key]),
            ...changes,
            'updated_at': nowIso,
          },
          onConflict: 'user_id,year',
        ),
      );

  Future<Json> _vision(int year, Json? row) async {
    final key = row?.filled('board_photo_key');
    return <String, Object?>{
      'id': row == null ? 'draft-vision-$year' : '${row['id']}',
      'year': year,
      'wordOfYear': row?.text('word_of_year') ?? '',
      'yearlyFocus': row?.text('yearly_focus') ?? '',
      'bigVision': _texts(row?['big_vision']),
      'nonNegotiables': _texts(row?['non_negotiables']),
      'gratitudeIntentions': _texts(row?['gratitude_intentions']),
      'boardPhotoUrl': key == null ? null : await softly(_photoUrl(key), null),
      'updatedAt': row == null ? nowIso : '${row['updated_at']}',
    };
  }

  /// A link to a private photo that works for an hour.
  Future<String?> _photoUrl(String key) async {
    final reply = await db.storage(
      'POST',
      'object/sign/$_photoBucket/$key',
      body: const <String, Object?>{'expiresIn': 3600},
    );
    final path = reply is Json ? reply.filled('signedURL') : null;
    return path == null ? null : '${db.baseUrl}/storage/v1$path';
  }

  String newPhotoKey(int year) => '$userId/vision/$year-${newUuid()}.webp';

  /// Whether a photo address is in this person's own folder.
  bool ownsPhoto(int year, String key) =>
      key.startsWith('$userId/vision/$year-') &&
      RegExp(r'^[A-Za-z0-9-]+/vision/\d{4}-[0-9a-f-]{36}\.webp$').hasMatch(key);

  Future<String> photoUploadUrl(String key) async {
    final reply = await db.storage(
      'POST',
      'object/upload/sign/$_photoBucket/$key',
      body: const <String, Object?>{},
    );
    final path = reply is Json ? reply.filled('url') : null;
    if (path == null) throw const DbError(502, message: 'No upload link.');
    return '${db.baseUrl}/storage/v1$path';
  }

  /// Shows an uploaded photo on the year's board and removes the one before.
  Future<Json> setVisionPhoto(int year, String key) async {
    final name = key.split('/').last;
    final found = await softly(
      db.storage('POST', 'object/list/$_photoBucket', body: <String, Object?>{
        'prefix': key.substring(0, key.lastIndexOf('/')),
        'search': name,
        'limit': 1,
        'offset': 0,
        'sortBy': const <String, Object?>{'column': 'name', 'order': 'asc'},
      }),
      null,
    );
    if (!jsonRows(found).any((file) => file['name'] == name)) {
      throw const ApiError(
        409,
        'VISION_PHOTO_MISSING',
        'The photo did not finish uploading. Try again.',
      );
    }
    final before = await _visionRow(year);
    final saved = await _saveVision(
        year, before, <String, Object?>{'board_photo_key': key});
    final old = before?.filled('board_photo_key');
    if (old != null && old != key) {
      await softly(
        db.storage('DELETE', 'object/$_photoBucket', body: <String, Object?>{
          'prefixes': <String>[old],
        }),
        null,
      );
    }
    return saved;
  }
}
