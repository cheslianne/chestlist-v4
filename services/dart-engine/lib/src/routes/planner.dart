import 'dart:convert';
import 'dart:math';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:shelf/shelf.dart';

import '../data/energy_store.dart';
import '../data/planner_store.dart';
import '../data/store.dart';
import '../data/supabase.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../security/crypto.dart';
import '../services/ai_json_service.dart';
import '../services/google_calendar_service.dart';
import '../services/receipt_reader.dart';

const String _clay = '#B85D43';
const String _calendarPurpose = 'google_calendar';
const int _maxReceiptBytes = 3 * 1024 * 1024;

const Rule _area = OneOf(<String>[
  'finances',
  'career',
  'growth',
  'health',
  'relationships',
  'home',
]);
const Rule _priority = OneOf(<String>['very_high', 'high', 'medium', 'low']);
const Rule _taskStatus = OneOf(<String>['not_started', 'in_progress', 'done']);
const Rule _projectStatus = OneOf(<String>['active', 'completed', 'archived']);
const Rule _categoryColor =
    OneOf(<String>['clay', 'sage', 'sky', 'butter', 'stone']);
const Rule _routineIcon = OneOf(<String>[
  'sun',
  'moon',
  'star',
  'heart',
  'book',
  'drop',
  'leaf',
  'cup',
]);
const Rule _hex = Text(trim: true, min: 3, max: 24);
const Rule _place = Number(whole: true, min: 0);
const Rule _minutes = Number(whole: true, min: 5, max: 720);
const Rule _startMinute = Number(whole: true, min: 0, max: 1439);
const Rule _endMinute = Number(whole: true, min: 1, max: 1440);
const Rule _price = Number(whole: true, min: 0, max: 100000000);
final Rule _date = dateText();
final Rule _uuid = uuidText();
final Rule _instant = Text(
  pattern: RegExp(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$'),
  message: 'Invalid ISO datetime',
);

Rule _name(int max) => Text(trim: true, min: 1, max: max);

final Rule _newProject = Fields(<String, Rule>{
  'title': _name(140),
  'lifeArea': _area.orElse('growth'),
  'color': _hex.orElse(_clay),
  'targetDate': _date.nullable.orElse(null),
  'status': _projectStatus.orElse('active'),
  'goalId': _uuid.nullable.orElse(null),
});

final Rule _projectPatch = Fields(<String, Rule>{
  'title': _name(140).optional,
  'lifeArea': _area.optional,
  'color': _hex.optional,
  'targetDate': _date.nullish,
  'status': _projectStatus.optional,
  'sortOrder': _place.optional,
  'goalId': _uuid.nullish,
});

final Rule _newTask = Fields(<String, Rule>{
  'projectId': _uuid.nullable.orElse(null),
  'title': _name(220),
  'category': _name(40).orElse('General'),
  'priority': _priority.orElse('medium'),
  'status': _taskStatus.orElse('not_started'),
  'isTopThree': const Flag().orElse(false),
  'scheduledDate': _date.nullable.orElse(null),
  'dueDate': _date.nullable.orElse(null),
  'estimatedMinutes': _minutes.nullable.orElse(null),
});

final Rule _taskPatch = Fields(<String, Rule>{
  'projectId': _uuid.nullish,
  'title': _name(220).optional,
  'category': _name(40).optional,
  'priority': _priority.optional,
  'status': _taskStatus.optional,
  'isTopThree': const Flag().optional,
  'scheduledDate': _date.nullish,
  'dueDate': _date.nullish,
  'estimatedMinutes': _minutes.nullish,
  'sortOrder': _place.optional,
});

final Rule _dayPlan = Fields(<String, Rule>{
  'affirmation': const Text(max: 280).optional,
  'hydrationTarget': const Number(whole: true, min: 1, max: 20).optional,
  'hydrationCups': const Number(whole: true, min: 0, max: 20).optional,
  'dailyNotes': const Text(max: 4000).optional,
  'eodWin': const Text(max: 400).optional,
  'eodGratitude': const Text(max: 400).optional,
  'eodTomorrowPlan': const Text(max: 500).optional,
  'topFocus': const Text(max: 200).optional,
});

final Rule _newRoutine = Fields(<String, Rule>{
  'name': _name(40),
  'icon': _routineIcon.orElse('sun'),
});
final Rule _routinePatch = Fields(
  <String, Rule>{'name': _name(40).optional, 'icon': _routineIcon.optional},
  check: (v) => v.isNotEmpty,
);
final Rule _step = Fields(<String, Rule>{'title': _name(80)});
final Rule _stepCheck =
    Fields(<String, Rule>{'date': _date, 'done': const Flag()});

final Rule _meal = Fields(<String, Rule>{
  'date': _date,
  'slot': const OneOf(
    <String>['breakfast', 'lunch', 'merienda', 'dinner', 'midnight_snack'],
  ),
  'title': const Text(trim: true, max: 80),
});
final Rule _newGrocery = Fields(<String, Rule>{
  'name': _name(60),
  'priceCentavos': _price.orElse(0),
});
final Rule _groceryPatch = Fields(
  <String, Rule>{
    'name': _name(60).optional,
    'priceCentavos': _price.optional,
    'bought': const Flag().optional,
  },
  check: (v) => v.isNotEmpty,
);

const Rule _categoryName = Text(collapse: true, min: 1, max: 40);
final Rule _newCategory = Fields(<String, Rule>{
  'name': _categoryName,
  'color': _categoryColor.orElse('stone'),
  'lifeArea': _area.nullable.orElse(null),
});
final Rule _categoryPatch = Fields(<String, Rule>{
  'name': _categoryName.optional,
  'color': _categoryColor.optional,
  'lifeArea': _area.nullish,
  'isArchived': const Flag().optional,
  'sortOrder': const Number(whole: true, min: 0, max: 999).optional,
});

const String _endFirst = 'End time must be after start time.';
bool _endsLater(Json block) =>
    block.whole('endMinute') > block.whole('startMinute');

final Rule _newBlock = Fields(
  <String, Rule>{
    'planDate': _date,
    'taskId': _uuid.nullable.orElse(null),
    'title': _name(160),
    'lifeArea': _area.nullable.orElse(null),
    'category': _name(40).nullable.orElse(null),
    'priority': _priority.orElse('medium'),
    'startMinute': _startMinute,
    'endMinute': _endMinute,
    'color': _hex.orElse(_clay),
    'source': const OneOf(<String>['manual', 'ics_import', 'ai_plan'])
        .orElse('manual'),
    'isCompleted': const Flag().orElse(false),
    'addToTasks': const Flag().orElse(false),
  },
  check: _endsLater,
  checkMessage: _endFirst,
);

final Rule _blockPatch = Fields(<String, Rule>{
  'planDate': _date.optional,
  'taskId': _uuid.nullish,
  'title': _name(160).optional,
  'lifeArea': _area.nullish,
  'category': _name(40).nullish,
  'priority': _priority.optional,
  'startMinute': _startMinute.optional,
  'endMinute': _endMinute.optional,
  'color': _hex.optional,
  'isCompleted': const Flag().optional,
});

final Rule _resetBody = Fields(<String, Rule>{
  'weekDate': _date.optional,
  'dispositions':
      const MapOf(OneOf(<String>['moved_next_week', 'inbox', 'archived']))
          .orElse(const <String, Object?>{}),
  'nextWeekFocus': const Text(max: 300).orElse(''),
  'reflectionNote': const Text(max: 1500).orElse(''),
  'totalSpentCentavos': const Number(whole: true, min: 0).orElse(0),
  'closingBalanceCentavos': const Number(whole: true).orElse(0),
  'habitCompletionPct': const Number(min: 0, max: 100).orElse(0),
});

final Rule _focusBody = Fields(<String, Rule>{
  'sessionDate': _date.optional,
  'timeBlockId': _uuid.nullable.orElse(null),
  'taskId': _uuid.nullable.orElse(null),
  'label': _name(140).orElse('Focus block'),
  'category': const OneOf(focusCategories).nullable.orElse(null),
  'durationSeconds':
      const Number(whole: true, min: 1, max: maxFocusSessionSeconds),
  'startedAt': _instant.optional,
  'endedAt': _instant.optional,
});

final Rule _icsBody = Fields(<String, Rule>{
  'icsContent': const Text(min: 1),
  'preview': const Flag().orElse(true),
  'referenceDate': _date.optional,
  'selectedUids': const Items(Text(min: 1, max: 200), max: 150).optional,
  'color': _hex.orElse('#2C5E5A'),
});

ApiError _failed(String code, String message) => ApiError(500, code, message);
ApiError _missing(String message, [String code = 'NOT_FOUND']) =>
    ApiError(404, code, message);
Refusal _refuse(String message, [String code = 'VALIDATION_ERROR']) =>
    (code: code, message: message);

const ApiError _categoryExists = ApiError(
  409,
  'CATEGORY_EXISTS',
  'You already have a category with that name.',
);
const ApiError _noReader = ApiError(
  503,
  'AI_UNAVAILABLE',
  'The receipt reader is not connected right now. You can type the items in.',
);

/// The `date` of the address, or today in Manila.
String _dayOf(Call c, [String name = 'date']) {
  final raw = (c.query(name) ?? '').trim();
  return isoDateOnly.hasMatch(raw) ? raw : c.today;
}

String _dayParam(Call c) {
  final date = c.param('date');
  if (isoDateOnly.hasMatch(date)) return date;
  throw const ApiError(
    400,
    'INVALID_DATE',
    'Please use a valid YYYY-MM-DD date.',
  );
}

/// The month around a day with a week on each side, as the month view shows it.
({String from, String to}) _monthWindow(String date) {
  final day = parseCalendarDate(date);
  return (
    from: addCalendarDays(
      formatCalendarDate(DateTime.utc(day.year, day.month)),
      -7,
    ),
    to: addCalendarDays(
      formatCalendarDate(DateTime.utc(day.year, day.month + 1, 0)),
      7,
    ),
  );
}

PlannerStore _store(Call c) => PlannerStore(c.db, c.userId, c.now);

void addPlannerRoutes(ApiRoutes routes) {
  _addCalendar(routes);
  _addMealsAndGroceries(routes);
  _addRoutines(routes);
  _addCategories(routes);
  _addDayAndBlocks(routes);
  _addTasksAndProjects(routes);
  _addReviews(routes);
  _addFocus(routes);
  _addIcsImport(routes);
}

void _addCalendar(ApiRoutes routes) {
  final services = routes.services;
  final config = services.config;
  final calendar = GoogleCalendarService(
    config: config,
    client: services.client,
    db: services.serverDb,
    now: services.now,
  );

  /// Saved events for the month, refreshed first when older than 30 minutes.
  /// A slow refresh goes on behind the answer.
  Future<Json> monthEvents(Call c, String date) async {
    Json? feed;
    try {
      feed = await calendar.load(c.userId);
      if (feed != null && calendar.isStale(feed)) {
        await calendar.sync(c.userId).timeout(const Duration(seconds: 5));
        feed = await calendar.load(c.userId) ?? feed;
      }
    } on Exception {
      // What was saved is shown.
    }
    final (:from, :to) = _monthWindow(date);
    return <String, Object?>{
      'googleCalendar': calendar.status(feed),
      'googleEvents': <Json>[
        for (final event in feed?.rows('events') ?? const <Json>[])
          if (event.text('date').compareTo(from) >= 0 &&
              event.text('date').compareTo(to) <= 0)
            event,
      ],
    };
  }

  routes
    ..get('/planner/google-calendar/auth-url', (c) {
      if (!config.googleCalendarConfigured) {
        throw const ApiError(
          400,
          'GOOGLE_CALENDAR_NOT_CONFIGURED',
          'Google sign-in for Calendar is not set up on the server yet.',
        );
      }
      return ok(<String, Object?>{
        'authUrl': buildGoogleCalendarAuthUrl(
          clientId: config.googleCalendarClientId,
          redirectUri: config.googleCalendarRedirectUri,
          state: signOAuthState(
            c.userId,
            _calendarPurpose,
            config.healthTokenEncryptionKey,
            c.now,
          ),
        ),
      });
    })
    // Google sends the browser here. The signed state says who it is for.
    ..get(
      '/integrations/google-calendar/callback',
      (c) async {
        Response back(String result) => Response.found(
              '${config.appUrl.replaceAll(RegExp(r'/+$'), '')}/?calendar=$result',
            );
        if (c.query('error') != null) return back('cancelled');
        final code = c.query('code') ?? '';
        final userId = config.googleCalendarConfigured && code.isNotEmpty
            ? verifyOAuthState(
                c.query('state') ?? '',
                _calendarPurpose,
                config.healthTokenEncryptionKey,
                c.now,
              )
            : null;
        if (userId == null) return back('expired');
        return back(await calendar.finishSignIn(userId, code));
      },
      open: true,
    )
    ..get(
      '/planner/google-calendar',
      (c) async => ok(calendar.status(await calendar.load(c.userId))),
      fail: _failed(
        'CALENDAR_STATUS_ERROR',
        'Could not check Google Calendar right now.',
      ),
    )
    ..put(
      '/planner/google-calendar',
      (c) async {
        final url = normalizeGoogleIcalUrl(c.body.text('url'));
        if (url == null) throw invalidCalendarLink;
        return ok(calendar.status(await calendar.connectLink(c.userId, url)));
      },
      body: const Fields(
        <String, Rule>{'url': Text(trim: true, min: 10, max: 500)},
      ),
      invalid: _refuse(invalidCalendarLink.message, invalidCalendarLink.code),
      fail: _failed(
        'CALENDAR_SAVE_ERROR',
        'Could not connect Google Calendar right now.',
      ),
    )
    ..post(
      '/planner/google-calendar/sync',
      (c) async => ok(await calendar.sync(c.userId)),
      fail: _failed(
        'CALENDAR_SYNC_ERROR',
        'Could not refresh Google Calendar right now.',
      ),
    )
    ..delete(
      '/planner/google-calendar',
      (c) async {
        await calendar.disconnect(c.userId);
        return ok(calendar.status(null));
      },
      fail: _failed(
        'CALENDAR_DISCONNECT_ERROR',
        'Could not disconnect Google Calendar right now.',
      ),
    )
    ..get(
      '/planner/dashboard',
      (c) async {
        final store = _store(c);
        final date = _dayOf(c);
        final week = getManilaWeekBounds(date);
        final month = _monthWindow(date);
        final (
          dailyPlan,
          recentPlans,
          weekBlocks,
          monthBlocks,
          tasks,
          projects,
          review,
          sessions,
          events
        ) = await (
          store.dayPlan(date),
          // An extra: the rest of Planner still loads without it.
          softly(
            store.dayPlans(
              addCalendarDays(date, -pastNotesDays),
              addCalendarDays(date, -1),
            ),
            const <Json>[],
          ),
          store.blocks(week.weekStart, week.weekEnd),
          store.blocks(month.from, month.to),
          store.tasks(),
          store.projects(),
          store.review(week.weekStart),
          store.focusSessions(date),
          monthEvents(c, date),
        ).wait;
        final todayBlocks =
            sortTimeBlocks(weekBlocks.where((b) => b['planDate'] == date));
        return ok(<String, Object?>{
          'date': date,
          'weekStart': week.weekStart,
          'weekEnd': week.weekEnd,
          'isSunday': week.isSunday,
          'sundayResetCompleted': review?['status'] == 'completed',
          'dailyPlan': dailyPlan,
          'pastDayNotes': pastDayNotes(recentPlans, date),
          'todayBlocks': todayBlocks,
          'weekBlocks': weekBlocks,
          'monthBlocks': monthBlocks,
          'tasks': tasks,
          'queues': categorizeSmartQueues(tasks, date),
          'priorityBuckets': bucketTasksByPriority(tasks),
          'projects': _withProgress(projects, tasks, date),
          'focusSessions': sessions,
          'plannedVsActual':
              computePlannedVsActual(date, todayBlocks, sessions),
          ...events,
        });
      },
      fail: _failed(
        'PLANNER_DASHBOARD_ERROR',
        'Could not load Planner right now.',
      ),
    );
}

List<Json> _withProgress(List<Json> projects, List<Json> tasks, String today) =>
    <Json>[
      for (final project in projects)
        <String, Object?>{
          ...project,
          'progress': computeProjectProgress(project, tasks, today),
        },
    ];

void _addMealsAndGroceries(ApiRoutes routes) {
  final ai = AiJsonService(
    config: routes.services.config,
    client: routes.services.client,
  );
  final gone = _missing('That item is gone.');

  routes
    ..get(
      '/planner/meals',
      (c) async {
        final store = _store(c);
        final week = getManilaWeekBounds(_dayOf(c));
        final (meals, groceries) = await (
          store.meals(week.weekStart, week.weekEnd),
          store.groceries(),
        ).wait;
        return ok(<String, Object?>{
          'weekStart': week.weekStart,
          'meals': meals,
          'groceries': groceries,
        });
      },
      fail: _failed('MEALS_ERROR', 'Could not load your meals.'),
    )
    ..put(
      '/planner/meals',
      (c) async => ok(<String, Object?>{
        'meal': await _store(c).setMeal(
          c.body.text('date'),
          c.body.text('slot'),
          c.body.text('title'),
        ),
      }),
      body: _meal,
      invalid: _refuse('Pick a day and a meal, up to 80 characters.'),
      fail: _failed('MEAL_SAVE_ERROR', 'Could not save that meal.'),
    )
    ..post(
      '/planner/groceries',
      (c) async => ok(
        <String, Object?>{'item': await _store(c).addGrocery(c.body)},
        status: 201,
      ),
      body: _newGrocery,
      invalid: _refuse('Give the item a name (up to 60 characters).'),
      fail: _failed('GROCERY_ERROR', 'Could not add that item.'),
    )
    ..patch(
      '/planner/groceries/<id>',
      (c) async {
        final item = await _store(c).updateGrocery(c.param('id'), c.body);
        if (item == null) throw gone;
        return ok(<String, Object?>{'item': item});
      },
      body: _groceryPatch,
      invalid: _refuse('Nothing to change.'),
      fail: _failed('GROCERY_ERROR', 'Could not update that item.'),
    )
    ..delete(
      '/planner/groceries/<id>',
      (c) async {
        if (!await _store(c).deleteGrocery(c.param('id'))) throw gone;
        return ok(const <String, Object?>{'deleted': true});
      },
      fail: _failed('GROCERY_ERROR', 'Could not remove that item.'),
    )
    ..post(
      '/planner/groceries/clear-bought',
      (c) async =>
          ok(<String, Object?>{'cleared': await _store(c).clearBought()}),
      fail: _failed('GROCERY_ERROR', 'Could not clear the list.'),
    )
    ..post(
      '/planner/groceries/scan-receipt',
      (c) async {
        final bytes = decodePhoto(c.body.text('imageBase64'));
        if (bytes.length < 16 || bytes.length > _maxReceiptBytes) {
          throw const ApiError(
            413,
            'RECEIPT_TOO_LARGE',
            'Please use a photo smaller than 3 MB.',
          );
        }
        final mime = detectImageMime(bytes);
        if (mime == null) {
          throw const ApiError(
            400,
            'INVALID_IMAGE_FORMAT',
            'Only real JPEG, PNG or WebP photos can be read.',
          );
        }
        if (!ai.canRead) throw _noReader;
        final Json? scan;
        try {
          scan = await readReceipt(ai, (bytes: bytes, mime: mime));
        } on AiNotConfigured {
          throw _noReader;
        }
        if (scan == null) {
          throw const ApiError(
            422,
            'UNREADABLE_RECEIPT',
            'I could not read items from that photo. Try a flat, well-lit photo of the whole receipt.',
          );
        }
        return ok(<String, Object?>{'scan': scan});
      },
      body: const Fields(
        <String, Rule>{'imageBase64': Text(min: 16, max: 5200000)},
      ),
      invalid: _refuse(
        'Please choose a JPEG, PNG or WebP photo of the receipt, up to 3 MB.',
        'INVALID_RECEIPT',
      ),
      fail: const ApiError(
        502,
        'RECEIPT_READ_ERROR',
        'Could not read the receipt. Please try again.',
      ),
      ai: true,
    );
}

void _addRoutines(ApiRoutes routes) {
  final noRoutine = _missing('Routine not found.');
  final noStep = _missing('Step not found.');
  Response done(bool found, ApiError missing, {int status = 200}) => found
      ? ok(const <String, Object?>{'ok': true}, status: status)
      : throw missing;

  final stepRefusal = _refuse('Write the step (up to 80 characters).');

  routes
    ..get(
      '/planner/routines',
      (c) async {
        final store = _store(c);
        final date = _dayOf(c);
        var routines = await store.routines(date);
        if (routines.isEmpty) routines = await store.seedRoutines(date);
        return ok(<String, Object?>{'routines': routines, 'date': date});
      },
      fail: _failed('ROUTINES_ERROR', 'Could not load your routines.'),
    )
    ..post(
      '/planner/routines',
      (c) async => ok(
        <String, Object?>{'routine': await _store(c).createRoutine(c.body)},
        status: 201,
      ),
      body: _newRoutine,
      invalid: _refuse('Give the routine a name (up to 40 characters).'),
      fail: _failed('ROUTINE_CREATE_ERROR', 'Could not add the routine.'),
    )
    ..patch(
      '/planner/routines/<id>',
      (c) async =>
          done(await _store(c).updateRoutine(c.param('id'), c.body), noRoutine),
      body: _routinePatch,
      invalid: _refuse('Check the routine name.'),
      fail: _failed('ROUTINE_UPDATE_ERROR', 'Could not update the routine.'),
    )
    ..delete(
      '/planner/routines/<id>',
      (c) async =>
          done(await _store(c).deleteRoutine(c.param('id')), noRoutine),
      fail: _failed('ROUTINE_DELETE_ERROR', 'Could not delete the routine.'),
    )
    ..post(
      '/planner/routines/<id>/items',
      (c) async => done(
        await _store(c).addStep(c.param('id'), c.body.text('title')),
        noRoutine,
        status: 201,
      ),
      body: _step,
      invalid: stepRefusal,
      fail: _failed('ROUTINE_ITEM_ERROR', 'Could not add the step.'),
    )
    ..patch(
      '/planner/routine-items/<id>',
      (c) async => done(
        await _store(c).renameStep(c.param('id'), c.body.text('title')),
        noStep,
      ),
      body: _step,
      invalid: stepRefusal,
      fail: _failed('ROUTINE_ITEM_ERROR', 'Could not update the step.'),
    )
    ..delete(
      '/planner/routine-items/<id>',
      (c) async => done(await _store(c).deleteStep(c.param('id')), noStep),
      fail: _failed('ROUTINE_ITEM_ERROR', 'Could not delete the step.'),
    )
    ..put(
      '/planner/routine-items/<id>/check',
      (c) async => done(
        await _store(c).checkStep(
          c.param('id'),
          c.body.text('date'),
          done: c.body.flag('done'),
        ),
        noStep,
      ),
      body: _stepCheck,
      invalid: _refuse('Pick a valid day.'),
      fail: _failed('ROUTINE_CHECK_ERROR', 'Could not save that tick.'),
    );
}

void _addCategories(ApiRoutes routes) {
  Future<T> named<T>(Future<T> Function() save) async {
    try {
      return await save();
    } on DbError catch (error) {
      if (error.isDuplicate) throw _categoryExists;
      rethrow;
    }
  }

  routes
    ..get(
      '/planner/categories',
      (c) async {
        final store = _store(c);
        var categories = await store.categories();
        if (categories.isEmpty) categories = await store.seedCategories();
        return ok(<String, Object?>{'categories': categories});
      },
      fail: _failed('CATEGORIES_ERROR', 'Could not load categories.'),
    )
    ..post(
      '/planner/categories',
      (c) async => ok(
        <String, Object?>{
          'category': await named(() => _store(c).createCategory(c.body)),
        },
        status: 201,
      ),
      body: _newCategory,
      invalid: _refuse('Give the category a name (up to 40 characters).'),
      fail: _failed('CATEGORY_CREATE_ERROR', 'Could not add the category.'),
    )
    ..patch(
      '/planner/categories/<id>',
      (c) async {
        final category =
            await named(() => _store(c).updateCategory(c.param('id'), c.body));
        if (category == null) throw _missing('Category not found.');
        return ok(<String, Object?>{'category': category});
      },
      body: _categoryPatch,
      invalid: _refuse('Check the category name and colour.'),
      fail: _failed('CATEGORY_UPDATE_ERROR', 'Could not update the category.'),
    );
}

void _addDayAndBlocks(ApiRoutes routes) {
  final noBlock = _missing('Time block not found.', 'TIME_BLOCK_NOT_FOUND');
  Response found(Json? block) =>
      block == null ? throw noBlock : ok(<String, Object?>{'timeBlock': block});

  routes
    ..get(
      '/planner/daily/<date>',
      (c) async {
        final date = _dayParam(c);
        final store = _store(c);
        final (plan, blocks) =
            await (store.dayPlan(date), store.blocks(date, date)).wait;
        return ok(<String, Object?>{
          'dailyPlan': plan,
          'timeBlocks': sortTimeBlocks(blocks),
        });
      },
      fail: _failed('DAILY_PLAN_ERROR', 'Could not load your daily plan.'),
    )
    ..put(
      '/planner/daily/<date>',
      (c) async => ok(<String, Object?>{
        'dailyPlan': await _store(c).saveDayPlan(_dayParam(c), c.body),
      }),
      before: _dayParam,
      body: _dayPlan,
      invalid:
          _refuse('Please check your daily plan fields.', 'INVALID_DAILY_PLAN'),
      fail: _failed('DAILY_PLAN_SAVE_ERROR', 'Could not save your daily plan.'),
    )
    ..get(
      '/planner/time-blocks',
      (c) async {
        final from = _dayOf(c, 'from');
        final to = c.query('to') ?? '';
        return ok(<String, Object?>{
          'timeBlocks': await _store(c).blocks(
            from,
            isoDateOnly.hasMatch(to) ? to : addCalendarDays(from, 6),
          ),
        });
      },
      fail: _failed('TIME_BLOCKS_ERROR', 'Could not load time blocks.'),
    )
    ..post(
      '/planner/time-blocks',
      (c) async {
        final store = _store(c);
        return ok(
          <String, Object?>{
            'timeBlock': c.body.flag('addToTasks') && c.body['taskId'] == null
                ? await store.createBlockWithTask(c.body)
                : await store.createBlock(c.body),
          },
          status: 201,
        );
      },
      body: _newBlock,
      invalid: (code: 'INVALID_TIME_BLOCK', message: null),
      fail: _failed('TIME_BLOCK_CREATE_ERROR', 'Could not add time block.'),
    )
    ..patch(
      '/planner/time-blocks/<id>',
      (c) async {
        if (c.body.containsKey('startMinute') &&
            c.body.containsKey('endMinute') &&
            !_endsLater(c.body)) {
          throw const ApiError(400, 'INVALID_TIME_RANGE', _endFirst);
        }
        return found(await _store(c).updateBlockAndTask(c.param('id'), c.body));
      },
      body: _blockPatch,
      invalid: _refuse('Invalid time block update.', 'INVALID_TIME_BLOCK'),
      fail: _failed('TIME_BLOCK_UPDATE_ERROR', 'Could not update time block.'),
    )
    ..post(
      '/planner/time-blocks/<id>/task',
      (c) async => found(await _store(c).addBlockToTasks(c.param('id'))),
      fail: _failed('TASK_CREATE_ERROR', 'Could not add it to your tasks.'),
    )
    ..delete(
      '/planner/time-blocks/<id>',
      (c) async {
        if (!await _store(c).deleteBlock(c.param('id'))) throw noBlock;
        return ok(const <String, Object?>{'deleted': true});
      },
      fail: _failed('TIME_BLOCK_DELETE_ERROR', 'Could not delete time block.'),
    );
}

void _addTasksAndProjects(ApiRoutes routes) {
  final noTask = _missing('Task not found.', 'TASK_NOT_FOUND');
  final noProject = _missing('Project not found.', 'PROJECT_NOT_FOUND');

  routes
    ..get(
      '/tasks',
      (c) async {
        final tasks = await _store(c).tasks();
        return ok(<String, Object?>{
          'tasks': tasks,
          'queues': categorizeSmartQueues(tasks, c.today),
          'priorityBuckets': bucketTasksByPriority(tasks),
        });
      },
      fail: _failed('TASKS_FETCH_ERROR', 'Could not load your tasks.'),
    )
    ..post(
      '/tasks',
      (c) async => ok(
        <String, Object?>{
          'task': await _store(c).createTask(<String, Object?>{
            ...c.body,
            'wasStartedBefore': c.body['status'] != 'not_started',
            'completedAt': c.body['status'] == 'done' ? c.nowIso : null,
            'deferredFromWeek': null,
          }),
        },
        status: 201,
      ),
      body: _newTask,
      invalid: (code: 'INVALID_TASK', message: null),
      fail: _failed('TASK_CREATE_ERROR', 'Could not add task.'),
    )
    ..patch(
      '/tasks/<id>',
      (c) async {
        final status = c.body['status'];
        final task = await _store(c).updateTaskAndBlocks(
          c.param('id'),
          <String, Object?>{
            ...c.body,
            if (status != null)
              'completedAt': status == 'done' ? c.nowIso : null,
            if (status == 'done' || status == 'in_progress')
              'wasStartedBefore': true,
          },
        );
        if (task == null) throw noTask;
        return ok(<String, Object?>{'task': task});
      },
      body: _taskPatch,
      invalid: _refuse('Invalid task update.', 'INVALID_TASK_UPDATE'),
      fail: _failed('TASK_UPDATE_ERROR', 'Could not update task.'),
    )
    ..delete(
      '/tasks/<id>',
      (c) async {
        if (!await _store(c).deleteTaskKeepBlocks(c.param('id'))) throw noTask;
        return ok(const <String, Object?>{'deleted': true});
      },
      fail: _failed('TASK_DELETE_ERROR', 'Could not delete task.'),
    )
    ..get(
      '/projects',
      (c) async {
        final store = _store(c);
        final (projects, tasks) = await (store.projects(), store.tasks()).wait;
        return ok(
          <String, Object?>{
            'projects': _withProgress(projects, tasks, c.today)
          },
        );
      },
      fail: _failed('PROJECTS_FETCH_ERROR', 'Could not load projects.'),
    )
    ..post(
      '/projects',
      (c) async => ok(
        <String, Object?>{'project': await _store(c).createProject(c.body)},
        status: 201,
      ),
      body: _newProject,
      invalid: _refuse('Please enter a valid project name.', 'INVALID_PROJECT'),
      fail: _failed('PROJECT_CREATE_ERROR', 'Could not create project.'),
    )
    ..patch(
      '/projects/<id>',
      (c) async {
        final project = await _store(c).updateProject(c.param('id'), c.body);
        if (project == null) throw noProject;
        return ok(<String, Object?>{'project': project});
      },
      body: _projectPatch,
      invalid: _refuse('Invalid project update.', 'INVALID_PROJECT_UPDATE'),
      fail: _failed('PROJECT_UPDATE_ERROR', 'Could not update project.'),
    )
    ..delete(
      '/projects/<id>',
      (c) async {
        if (!await _store(c).deleteProject(c.param('id'))) throw noProject;
        return ok(const <String, Object?>{'deleted': true});
      },
      fail: _failed('PROJECT_DELETE_ERROR', 'Could not delete project.'),
    );
}

void _addReviews(ApiRoutes routes) {
  Future<({List<Json> tasks, Json energy})> week(
      Call c, String from, String to) async {
    final (tasks, logs) = await (
      _store(c).tasks(),
      EnergyStore(c.db, c.userId, c.now, c.config).logs(from, to),
    ).wait;
    return (tasks: tasks, energy: computePersonalPatternStats(logs));
  }

  routes
    ..get(
      '/reviews/sunday-reset',
      (c) async {
        final bounds = getManilaWeekBounds(_dayOf(c, 'week'));
        final (data, review) = await (
          week(c, bounds.weekStart, bounds.weekEnd),
          _store(c).review(bounds.weekStart),
        ).wait;
        final found = detectUnaccomplishedWeekTasks(
          data.tasks,
          bounds.weekStart,
          bounds.weekEnd,
        );
        return ok(<String, Object?>{
          'weekStart': bounds.weekStart,
          'resetDate': bounds.weekEnd,
          'nextWeekStart': addCalendarDays(bounds.weekEnd, 1),
          'isSunday': bounds.isSunday,
          'completedTasks': found.completed,
          'unaccomplishedTasks': found.unaccomplished,
          'energySummary': <String, Object?>{
            'daysTracked': data.energy['daysTracked'],
            'avgSleepMinutes': data.energy['avgSleepMinutes'],
            'topMood': data.energy['topMood'],
          },
          'existingReview': review,
          'financeTimingNote':
              'Your weekly budget stays open through Sunday 11:59 PM Manila time — evening expenses still count toward this week.',
        });
      },
      fail: _failed(
        'SUNDAY_RESET_LOAD_ERROR',
        'Could not prepare your Sunday Reset.',
      ),
    )
    ..post(
      '/reviews/sunday-reset/complete',
      (c) async {
        final store = _store(c);
        final day = c.body.textOrNull('weekDate') ?? c.today;
        final bounds = getManilaWeekBounds(day);
        final data = await week(c, bounds.weekStart, bounds.weekEnd);
        final found = detectUnaccomplishedWeekTasks(
          data.tasks,
          bounds.weekStart,
          bounds.weekEnd,
        );
        final snapshot = buildWeeklyReviewSnapshot(
          referenceDate: day,
          completedCount: found.completed.length,
          unaccomplishedTasks: found.unaccomplished,
          dispositions: c.body['dispositions']! as Json,
        );
        final nextWeek = snapshot['nextWeekStart'];
        final items = snapshot.rows('unaccomplishedItems');
        for (final item in items) {
          final id = item.text('taskId');
          if (item['disposition'] == 'archived') {
            await store.deleteTaskKeepBlocks(id);
          } else {
            final date = item['disposition'] == 'inbox' ? null : nextWeek;
            await store.updateTask(id, <String, Object?>{
              'scheduledDate': date,
              'dueDate': date,
              'deferredFromWeek': snapshot['weekStart'],
              'isTopThree': false,
            });
          }
        }
        final review = await store.saveReview(<String, Object?>{
          ...snapshot,
          'habitCompletionPct': c.body['habitCompletionPct'],
          'avgSleepMinutes': data.energy['avgSleepMinutes'],
          'topMood': data.energy['topMood'],
          'totalSpentCentavos': c.body['totalSpentCentavos'],
          'closingBalanceCentavos': c.body['closingBalanceCentavos'],
          'nextWeekFocus': c.body.text('nextWeekFocus').trim(),
          'reflectionNote': c.body.text('reflectionNote').trim(),
        });
        return ok(<String, Object?>{
          'review': review,
          'updatedTasksCount': items.length,
          'nextWeekStart': nextWeek,
        });
      },
      body: _resetBody,
      invalid: _refuse(
        'Please check your Sunday Reset choices and try again.',
        'INVALID_SUNDAY_RESET',
      ),
      fail: _failed(
        'SUNDAY_RESET_SAVE_ERROR',
        'Could not save your Sunday Reset right now.',
      ),
    )
    ..get(
      '/reviews/weekly',
      (c) async {
        final asked = jsNumber(c.query('limit') ?? '');
        final limit = asked.isNaN || asked == 0 ? 16 : asked;
        return ok(<String, Object?>{
          'reviews': await _store(c).reviews(min(52, max(1, limit)).toInt()),
        });
      },
      fail: _failed(
        'WEEKLY_REVIEWS_ERROR',
        'Could not load your past weekly resets.',
      ),
    );
}

void _addFocus(ApiRoutes routes) {
  Future<(List<Json>, Json)> report(Call c, String date) async {
    final store = _store(c);
    final (blocks, sessions) =
        await (store.blocks(date, date), store.focusSessions(date)).wait;
    return (sessions, computePlannedVsActual(date, blocks, sessions));
  }

  routes
    ..get(
      '/planner/reflect',
      (c) async {
        final (sessions, summary) = await report(c, _dayOf(c));
        return ok(
          <String, Object?>{'focusSessions': sessions, 'report': summary},
        );
      },
      fail: _failed(
        'FOCUS_REFLECT_ERROR',
        'Could not load your daily focus reflection right now.',
      ),
    )
    ..post(
      '/planner/focus-sessions',
      (c) async {
        final date = c.body.textOrNull('sessionDate') ?? c.today;
        final endedAt = c.body.textOrNull('endedAt') ?? c.nowIso;
        final length = Duration(seconds: c.body.whole('durationSeconds'));
        final session = await _store(c).createFocusSession(<String, Object?>{
          ...c.body,
          'sessionDate': date,
          'startedAt': c.body.textOrNull('startedAt') ??
              isoMillis(DateTime.parse(endedAt).subtract(length)),
          'endedAt': endedAt,
        });
        final (_, summary) = await report(c, date);
        return ok(
          <String, Object?>{'session': session, 'report': summary},
          status: 201,
        );
      },
      body: _focusBody,
      invalid: _refuse(
        'Please log a focus session between 1 second and 4 hours.',
        'INVALID_FOCUS_SESSION',
      ),
      fail: _failed(
        'FOCUS_SESSION_SAVE_ERROR',
        'Could not save your focus session right now.',
      ),
    )
    ..delete(
      '/planner/focus-sessions/<id>',
      (c) async {
        if (!await _store(c).deleteFocusSession(c.param('id'))) {
          throw _missing('Focus session not found.', 'FOCUS_SESSION_NOT_FOUND');
        }
        return ok(const <String, Object?>{'deleted': true});
      },
      fail: _failed(
        'FOCUS_SESSION_DELETE_ERROR',
        'Could not delete that focus session.',
      ),
    );
}

void _addIcsImport(ApiRoutes routes) => routes.post(
      '/planner/import-ics',
      (c) async {
        final text = c.body.text('icsContent');
        if (utf8.encode(text).length > maxIcsBytes) {
          throw const ApiError(
            413,
            'ICS_TOO_LARGE',
            'Calendar file exceeds the 1 MB limit. Try exporting a single term or month.',
          );
        }
        final Json result;
        try {
          result = parseIcsCalendar(
              text, c.body.textOrNull('referenceDate') ?? c.today);
        } on FormatException catch (error) {
          throw ApiError(400, 'ICS_PARSE_ERROR', error.message);
        }
        if (c.body.flag('preview')) {
          return ok(<String, Object?>{'preview': true, ...result});
        }
        final selected = c.body['selectedUids'] as List<Object?>?;
        final saved = await _store(c).importBlocks(<Json>[
          for (final event in result.rows('events'))
            if (selected == null || selected.contains(event['externalIcsUid']))
              <String, Object?>{
                'planDate': event['planDate'],
                'taskId': null,
                'title': event['title'],
                'lifeArea': 'career',
                'priority': 'medium',
                'startMinute': event['startMinute'],
                'endMinute': event['endMinute'],
                'color': c.body['color'],
                'source': 'ics_import',
                'externalIcsUid': event['externalIcsUid'],
                'isCompleted': false,
              },
        ]);
        return ok(
          <String, Object?>{
            'preview': false,
            'importedCount': saved.blocks.length,
            'skippedDuplicates': saved.skipped,
            'blocks': saved.blocks,
            'warnings': result['warnings'],
          },
          status: 201,
        );
      },
      body: _icsBody,
      invalid: _refuse(
        'Please choose a valid .ics calendar file to import.',
        'INVALID_ICS_PAYLOAD',
      ),
      fail: const ApiError(
        400,
        'ICS_PARSE_ERROR',
        'Could not read that .ics calendar file.',
      ),
    );
