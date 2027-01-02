import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/energy_store.dart';
import '../data/growth_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';

const Rule _cadence = OneOf(<String>['daily', 'weekly', 'monthly', 'yearly']);
const Rule _title = Text(trim: true, min: 1, max: 140);
const Rule _weeklyGoal = Number(whole: true, min: 1, max: 7);
const Rule _short = Text(trim: true, min: 1, max: 40);
const Rule _color = Text(trim: true, min: 3, max: 24);
const Rule _days = Items(Number(whole: true, min: 0, max: 6), max: 7);

const ApiError _notFound = ApiError(404, 'HABIT_NOT_FOUND', 'Habit not found.');

const Map<String, int> _mostActive = <String, int>{
  'daily': maxActiveDailyHabits,
  'monthly': maxActiveMonthlyHabits,
  'yearly': maxActiveYearlyHabits,
};

bool _isWhole(num value, int from, int to) =>
    value >= from && value <= to && value == value.truncate();

bool isGoodYear(num year) => _isWhole(year, 2020, 2100);

/// A whole number from the address, or [fallback] when it is missing, zero or
/// not a number.
int numberOr(String? raw, int fallback) {
  final value = jsNumber(raw);
  return !value.isFinite || value == 0 ? fallback : value.toInt();
}

int yearOf(String date) => int.parse(date.substring(0, 4));

GrowthStore _store(Call c) => GrowthStore(c.db, c.userId, c.now);

void addHabitRoutes(ApiRoutes routes) {
  routes
    ..get(
      '',
      (c) async => ok(<String, Object?>{
        'habits': await _store(c)
            .habits(archived: c.query('includeArchived') != 'false'),
      }),
      fail: const ApiError(
          500, 'HABITS_LIST_ERROR', 'Could not load your habits.'),
    )
    ..post(
      '',
      (c) async {
        final store = _store(c);
        final cadence = c.body.text('cadence');
        final most = _mostActive[cadence];
        final active = (await store.habits(archived: false))
            .where((h) => h['cadence'] == cadence)
            .length;
        if (most != null && active >= most) {
          throw ApiError(
            400,
            'HABIT_LIMIT_REACHED',
            'You can keep up to $most active $cadence habits at once.'
                '${cadence == 'daily' ? ' Archive one first to make room.' : ''}',
          );
        }
        // Only daily habits have days, and the weekly goal follows them (ADR-041).
        final days = cadence == 'daily'
            ? normalizeDaysOfWeek(c.body['daysOfWeek'])
            : null;
        final habit = await store.createHabit(<String, Object?>{
          ...c.body,
          'daysOfWeek': days,
          if (days != null) 'weeklyGoalCount': days.length,
          'isArchived': false,
        });
        return ok(<String, Object?>{'habit': habit}, status: 201);
      },
      body: Fields(<String, Rule>{
        'title': _title,
        'cadence': _cadence.orElse('daily'),
        'weeklyGoalCount': _weeklyGoal.orElse(5),
        'daysOfWeek': _days.nullish,
        'lifeArea': const OneOf(lifeAreas).orElse('growth'),
        'category': _short.nullable.orElse(null),
        'icon': _short.orElse('sprout'),
        'color': _color.orElse('#6D8C54'),
      }),
      invalid: (code: 'INVALID_HABIT', message: null),
      fail:
          const ApiError(500, 'HABIT_CREATE_ERROR', 'Could not create habit.'),
    )
    ..get(
      '/monthly',
      (c) async {
        final store = _store(c);
        final today = c.today;
        final year = numberOr(c.query('year'), yearOf(today)).clamp(2020, 2100);
        final month =
            numberOr(c.query('month'), int.parse(today.substring(5, 7)))
                .clamp(1, 12);
        // The whole year, and 60 days before the month for streaks.
        final lookback = addCalendarDays('$year-${pad2(month)}-01', -60);
        final yearStart = '$year-01-01';
        final yearEnd = '$year-12-31';
        final (habits, logs, learning) = await (
          store.habits(),
          store.habitLogs(
            lookback.compareTo(yearStart) < 0 ? lookback : yearStart,
            today.compareTo(yearEnd) > 0 ? today : yearEnd,
          ),
          store.learning(year, month),
        ).wait;
        return ok(<String, Object?>{
          'year': year,
          'month': month,
          'todayStr': today,
          'habits': habits,
          'logs': logs,
          'analytics': computeMonthlyHabitAnalytics(
            habits: habits,
            logs: logs,
            year: year,
            month: month,
            todayStr: today,
          ),
          'monthlyLearning': learning,
        });
      },
      fail: const ApiError(
        500,
        'HABITS_MONTHLY_ERROR',
        'Could not load monthly habit tracker.',
      ),
    )
    ..put(
      '/monthly/<year>/<month>/notes',
      (c) async {
        final year = jsNumber(c.param('year'));
        final month = jsNumber(c.param('month'));
        if (!isGoodYear(year) || !_isWhole(month, 1, 12)) {
          throw const ApiError(
            400,
            'INVALID_MONTH',
            'Please provide a valid year and month.',
          );
        }
        return ok(<String, Object?>{
          'monthlyLearning':
              await _store(c).saveLearning(year.toInt(), month.toInt(), c.body),
        });
      },
      body: Fields(<String, Rule>{
        'learnings':
            const Items(Text(trim: true, min: 1, max: 240), max: 25).optional,
        'habitReflection': const Text(max: 1500).optional,
        'moodReflection': const Text(max: 1500).optional,
        'reminders':
            const Items(Text(trim: true, min: 1, max: 180), max: 20).optional,
      }),
      invalid: (
        code: 'INVALID_MONTHLY_NOTES',
        message: 'Please check your monthly notes.',
      ),
      fail: const ApiError(
        500,
        'MONTHLY_NOTES_SAVE_ERROR',
        'Could not save monthly notes.',
      ),
    )
    ..get(
      '/yearly/<year>',
      (c) async {
        final asked = jsNumber(c.param('year'));
        if (!asked.isNaN && asked != 0 && !isGoodYear(asked)) {
          throw const ApiError(
              400, 'INVALID_YEAR', 'Please choose a valid year.');
        }
        final year = numberOr(c.param('year'), yearOf(c.today));
        final store = _store(c);
        final (habits, logs, energy) = await (
          store.habits(),
          store.habitLogs('$year-01-01', '$year-12-31'),
          EnergyStore(c.db, c.userId, c.now, c.config)
              .logs('$year-01-01', '$year-12-31'),
        ).wait;
        return ok(<String, Object?>{
          'dashboard': computeYearlyHabitDashboard(
            habits: habits,
            logs: logs,
            energyLogs: energy,
            year: year,
            todayStr: c.today,
          ),
        });
      },
      fail: const ApiError(
        500,
        'HABITS_YEARLY_ERROR',
        'Could not load yearly habit overview.',
      ),
    )
    ..put(
      '/<id>/tick',
      (c) async {
        final store = _store(c);
        final id = c.param('id');
        final habits = await store.habits();
        if (!habits.any((h) => h['id'] == id)) throw _notFound;
        final date = c.body.filled('logDate') ?? c.today;
        final log = await store.tickHabit(id, date, c.body);
        final done = (await store.habitLogs(date, date))
            .where((l) => l.flag('completed'))
            .map((l) => l['habitId'])
            .toSet();
        final daily = habits
            .where((h) => h['cadence'] == 'daily' && !h.flag('isArchived'))
            .toList();
        final percent = daily.isEmpty
            ? 0
            : jsRound(
                daily.where((h) => done.contains(h['id'])).length /
                    daily.length *
                    100,
              );
        return ok(<String, Object?>{
          'log': log,
          'dayPct': percent,
          'dayTree': getHabitTreeStage(percent),
        });
      },
      body: Fields(<String, Rule>{
        'logDate': dateText().optional,
        'completed': const Flag(),
        'durationMinutes': const Number(whole: true, min: 0, max: 1440).nullish,
        'note': const Text(max: 400).optional,
      }),
      invalid: (
        code: 'INVALID_TICK',
        message: 'Please provide a valid tick payload.',
      ),
      fail: const ApiError(
          500, 'HABIT_TICK_ERROR', 'Could not update habit check.'),
    )
    ..patch(
      '/<id>',
      (c) async {
        final patch = <String, Object?>{...c.body};
        if (patch.containsKey('daysOfWeek')) {
          final days = normalizeDaysOfWeek(patch['daysOfWeek']);
          patch['daysOfWeek'] = days;
          if (days != null) patch['weeklyGoalCount'] = days.length;
        }
        if (patch['cadence'] != null && patch['cadence'] != 'daily') {
          patch['daysOfWeek'] = null;
        }
        final habit = await _store(c).updateHabit(c.param('id'), patch);
        if (habit == null) throw _notFound;
        return ok(<String, Object?>{'habit': habit});
      },
      body: Fields(<String, Rule>{
        'title': _title.optional,
        'cadence': _cadence.optional,
        'weeklyGoalCount': _weeklyGoal.optional,
        'daysOfWeek': _days.nullish,
        'lifeArea': const OneOf(lifeAreas).optional,
        'category': _short.nullish,
        'icon': _short.optional,
        'color': _color.optional,
        'isArchived': const Flag().optional,
        'sortOrder': const Number(whole: true, min: 0).optional,
      }),
      invalid: (code: 'INVALID_HABIT_UPDATE', message: 'Invalid habit update.'),
      fail:
          const ApiError(500, 'HABIT_UPDATE_ERROR', 'Could not update habit.'),
    )
    ..delete(
      '/<id>',
      (c) async => await _store(c).deleteHabit(c.param('id'))
          ? ok(const <String, Object?>{'deleted': true})
          : throw _notFound,
      fail:
          const ApiError(500, 'HABIT_DELETE_ERROR', 'Could not delete habit.'),
    );
}
