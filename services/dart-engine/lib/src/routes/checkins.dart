import 'dart:math';

import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/checkin_store.dart';
import '../data/companion_store.dart';
import '../data/energy_store.dart';
import '../data/growth_store.dart';
import '../data/planner_store.dart';
import '../data/store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import 'habits.dart' show isGoodYear, yearOf;

const List<Json> _none = <Json>[];
const ApiError _invalidAnswers = ApiError(
  400,
  'INVALID_CHECKIN',
  'Please check your answers and try again.',
);

final Rule _yesNo = const Flag().nullish;
const Rule _scale = Number(whole: true, min: 1, max: 5);

final Rule _answers = Fields(<String, Rule>{
  'date': dateText().optional,
  'part': const OneOf(<String>['morning', 'night', 'edit']),
  'sleepQuality': _scale.nullish,
  'energy': _scale.nullish,
  'priorities': Items(
    Fields(<String, Rule>{
      'text': const Text(max: maxPriorityLength),
      'done': const Flag().optional,
    }),
    max: maxPriorities,
  ).optional,
  'emotions': Items(OneOf(emotionLabels.keys.toList()), max: maxEmotionsPerDay)
      .optional,
  'criedCount': const Number(whole: true, min: 0, max: 20).nullish,
  'positive': const Text(max: maxPositiveLength).optional,
  'song': const Fields(<String, Rule>{
    'title': Text(trim: true, max: maxSongFieldLength),
    'artist': Text(trim: true, max: maxSongFieldLength),
  }).nullish,
  'waterGlasses': const Number(whole: true, min: 0, max: 30).nullish,
  'screenTimeMinutes': const Number(whole: true, min: 0, max: 1440).nullish,
  'habits': Fields(
    <String, Rule>{'studied': _yesNo, 'prayed': _yesNo, 'read': _yesNo},
  ).optional,
  'bookTitle': const Text(max: maxBookTitleLength).optional,
  'moments': Fields(
    <String, Rule>{'friends': _yesNo, 'newPlace': _yesNo, 'fastFood': _yesNo},
  ).optional,
});

/// One check-in with the same answers given elsewhere filled in (ADR-034).
Json _shown(Json checkin, Json? log, Json? plan, List<Json> tasks) =>
    <String, Object?>{
      ...checkin,
      'energy': resolveCheckinEnergy(
        checkin.numOrNull('energy')?.toInt(),
        log?.textOrNull('energyLevel'),
      ),
      'priorities': resolvePriorities(
        checkin.rows('priorities'),
        top3ForDate(tasks, checkin.text('logDate')),
      ),
      'positive':
          resolvePositive(checkin.text('positive'), plan?.text('eodWin') ?? ''),
    };

int? _cups(Json? plan) {
  final cups = plan?.whole('hydrationCups') ?? 0;
  return cups > 0 ? cups : null;
}

/// The stores a check-in touches.
class _Day {
  _Day(Call c)
      : checkins = CheckinStore(c.db, c.userId, c.now, c.config),
        energy = EnergyStore(c.db, c.userId, c.now, c.config),
        planner = PlannerStore(c.db, c.userId, c.now),
        companion = CompanionStore(c.db, c.userId, c.now, c.serverDb);

  final CheckinStore checkins;
  final EnergyStore energy;
  final PlannerStore planner;
  final CompanionStore companion;

  Future<Json> page(String date, Json checkin) async {
    final (log, plan, tasks, profile) = await (
      softly(energy.log(date), null),
      softly<Json?>(planner.dayPlan(date), null),
      softly(planner.tasks(), _none),
      softly<Json?>(companion.profile(), null),
    ).wait;
    final stages = log?['sleepStages'];
    return <String, Object?>{
      'checkin': _shown(checkin, log, plan, tasks),
      'auto': <String, Object?>{
        'sleepMinutes': log?['sleepMinutes'],
        'deepSleepMinutes': stages is Map ? stages['deepMin'] : null,
        'steps': log?['steps'],
        'hydrationCups': _cups(plan),
      },
      'streak': <String, Object?>{
        'current': profile?['currentStreak'] ?? 0,
        'best': profile?['bestStreak'] ?? 0,
      },
    };
  }

  /// One answer, many places (ADR-034). A part that fails never loses the
  /// check-in itself.
  Future<void> share(String date, Json body, Json? before, Json saved) async {
    await softly<void>(_sharePlan(date, body, before), null);
    if (body.numOrNull('energy') case final num energyNumber) {
      await softly<void>(_shareEnergy(date, energyNumber), null);
    }
    if (body.containsKey('priorities')) {
      await softly<void>(_shareTop3(date, saved.rows('priorities')), null);
    }
  }

  Future<void> _sharePlan(String date, Json body, Json? before) async {
    final positive = body.textOrNull('positive');
    final plan = positive == null
        ? null
        : await softly<Json?>(planner.dayPlan(date), null);
    final water = body.numOrNull('waterGlasses');
    final patch = <String, Object?>{
      if (water != null) 'hydrationCups': min(20, water.toInt()),
      if (positive != null &&
          plan != null &&
          shouldCopyPositiveToWin(
            positive,
            before?.text('positive') ?? '',
            plan.text('eodWin'),
          ))
        'eodWin': positive.trim(),
    };
    if (patch.isNotEmpty) await planner.saveDayPlan(date, patch);
  }

  Future<void> _shareEnergy(String date, num number) async {
    final level = energyNumberToLevel(number);
    final (log, cycle) =
        await (softly(energy.log(date), null), energy.cycle()).wait;
    if (log?['energyLevel'] == level) return;
    await energy.saveLog(date, <String, Object?>{
      'energyLevel': level,
      'recommendedCapacityMinutes': dayCapacity(
        cycle,
        date,
        energyLevel: level,
        sleepMinutes: log?.numOrNull('sleepMinutes'),
      ),
    });
  }

  Future<void> _shareTop3(String date, List<Json> priorities) async {
    final plan =
        planTop3Sync(priorities, top3ForDate(await planner.tasks(), date));
    Json doneFields(Json item) => <String, Object?>{
          'status': item.flag('done') ? 'done' : 'not_started',
          'completedAt': item.flag('done') ? planner.nowIso : null,
        };
    for (final item in plan.rows('create')) {
      await planner.createTask(<String, Object?>{
        'projectId': null,
        'title': item['title'],
        'category': 'General',
        'priority': 'high',
        'wasStartedBefore': false,
        'isTopThree': true,
        'scheduledDate': date,
        'dueDate': null,
        'estimatedMinutes': null,
        'deferredFromWeek': null,
        ...doneFields(item),
      });
    }
    for (final item in plan.rows('update')) {
      await planner.updateTaskAndBlocks(item.text('id'), doneFields(item));
    }
    for (final id in plan.texts('unstar')) {
      await planner
          .updateTask(id, const <String, Object?>{'isTopThree': false});
    }
  }
}

/// Morning and night check-ins and the year grids (ADR-030). Logs never hold
/// answers.
void addCheckinRoutes(ApiRoutes routes) {
  routes
    ..get(
      '/day',
      (c) async {
        final date = c.query('date') ?? c.today;
        if (!isoDateOnly.hasMatch(date)) {
          throw const ApiError(400, 'INVALID_DATE', 'Invalid date.');
        }
        final day = _Day(c);
        final (checkin, recent) = await (
          day.checkins.checkin(date),
          softly(
            day.checkins.checkins(
                addCalendarDays(date, -120), addCalendarDays(date, -1)),
            _none,
          ),
        ).wait;
        return ok(<String, Object?>{
          ...await day.page(date, checkin ?? emptyCheckin(date)),
          'lastBookTitle':
              recent.map((r) => r.filled('bookTitle')).nonNulls.lastOrNull ??
                  '',
        });
      },
      fail: const ApiError(
        500,
        'CHECKIN_LOAD_ERROR',
        'Could not load your check-in.',
      ),
    )
    ..put(
      '/day',
      (c) async {
        final date = c.body.textOrNull('date') ?? c.today;
        if (date.compareTo(c.today) > 0) throw _invalidAnswers;
        final day = _Day(c);
        final before = await day.checkins.checkin(date);
        final song = c.body['song'] as Json?;
        final saved = await day.checkins.save(date, before, <String, Object?>{
          ...c.body,
          if (song != null &&
              song.filled('title') == null &&
              song.filled('artist') == null)
            'song': null,
        });
        await day.share(date, c.body, before, saved);
        var stars = 0;
        if (c.body['part'] == 'night' &&
            date == c.today &&
            before?['nightDoneAt'] == null) {
          stars = (await softly<({bool already, int stars})?>(
                day.companion.checkIn(c.today),
                null,
              ))
                  ?.stars ??
              0;
        }
        return ok(
          <String, Object?>{
            ...await day.page(date, saved),
            'starsAwarded': stars
          },
        );
      },
      body: _answers,
      invalid: (code: _invalidAnswers.code, message: _invalidAnswers.message),
      fail: const ApiError(
        500,
        'CHECKIN_SAVE_ERROR',
        'Could not save your check-in. Please try again.',
      ),
    )
    ..get(
      '/year',
      (c) async {
        final year = jsNumber(c.query('year') ?? yearOf(c.today));
        if (!isGoodYear(year)) {
          throw const ApiError(400, 'INVALID_YEAR', 'Invalid year.');
        }
        return ok(await _yearPage(c, year.toInt()));
      },
      fail: const ApiError(
        500,
        'CHECKIN_YEAR_ERROR',
        'Could not load your trackers.',
      ),
    );
}

Future<Json> _yearPage(Call c, int year) async {
  final from = '$year-01-01';
  final to = '$year-12-31';
  final day = _Day(c);
  final growth = GrowthStore(c.db, c.userId, c.now);
  final (checkins, logs, habits, habitLogs, sessions, plans, tasks) = await (
    day.checkins.checkins(from, to),
    softly(day.energy.logs(from, to), _none),
    softly(growth.habits(archived: false), _none),
    softly(growth.habitLogs(from, to), _none),
    softly(day.planner.focusSessionsBetween(from, to), _none),
    softly(day.planner.dayPlans(from, to), _none),
    softly(day.planner.tasks(), _none),
  ).wait;
  final dailyHabits = habits
      .where((h) => h['cadence'] == 'daily' && !h.flag('isArchived'))
      .toList();
  final dailyIds = dailyHabits.map((h) => h['id']).toSet();

  final checkinOn = <String, Json>{
    for (final x in checkins) x.text('logDate'): x
  };
  final logOn = <String, Json>{for (final x in logs) x.text('logDate'): x};
  final cupsOn = <String, int>{
    for (final plan in plans)
      if (_cups(plan) case final int cups) plan.text('planDate'): cups,
  };
  final focusOn = <String, List<Json>>{};
  for (final session in sessions) {
    focusOn
        .putIfAbsent(session.text('sessionDate'), () => <Json>[])
        .add(session);
  }
  final habitsOn = <String, List<String>>{};
  for (final log in habitLogs) {
    if (log.flag('completed') && dailyIds.contains(log['habitId'])) {
      habitsOn
          .putIfAbsent(log.text('logDate'), () => <String>[])
          .add(log.text('habitId'));
    }
  }
  final dates = <String>{
    ...checkinOn.keys,
    ...logOn.keys,
    ...habitsOn.keys,
    ...focusOn.keys,
    ...cupsOn.keys,
    for (final task in tasks)
      if (task.flag('isTopThree') &&
          task.text('scheduledDate').startsWith('$year-'))
        task.text('scheduledDate'),
  }.toList()
    ..sort();

  return <String, Object?>{
    'year': year,
    'days': <Json>[
      for (final date in dates)
        () {
          final log = logOn[date];
          final checkin = checkinOn[date] ?? emptyCheckin(date);
          final glasses = checkin.numOrNull('waterGlasses')?.toInt();
          final cups = cupsOn[date];
          return toGridDay(
            <String, Object?>{
              ..._shown(checkin, log, null, tasks),
              // Both count the same glasses; the higher number is the newest.
              'waterGlasses': glasses != null && cups != null
                  ? max(glasses, cups)
                  : glasses ?? cups,
            },
            sleepMinutes: log?.numOrNull('sleepMinutes'),
            steps: log?.numOrNull('steps'),
            habitsDone: habitsOn[date] ?? const <String>[],
            focus: focusMinutesByCategory(focusOn[date] ?? _none),
          );
        }(),
    ],
    'habits': <Json>[
      for (final habit in dailyHabits)
        <String, Object?>{
          for (final key in const <String>['id', 'title', 'color'])
            key: habit[key],
        },
    ],
  };
}
