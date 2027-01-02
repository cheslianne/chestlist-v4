import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/growth_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import 'habits.dart' show isGoodYear, numberOr, yearOf;

const Rule _area = OneOf(lifeAreas);
const Rule _dimension = OneOf(compassDimensions);
const Rule _status = OneOf(<String>['not_started', 'in_progress', 'achieved']);
const Rule _cardTitle = Text(trim: true, min: 1, max: 160);
const Rule _goalTitle = Text(trim: true, min: 1, max: 180);
const Rule _description = Text(max: 600);
const Rule _icon = Text(trim: true, max: 40);
const Rule _year = Number(whole: true, min: 2020, max: 2100);
const Rule _month = Number(whole: true, min: 1, max: 12);
const Rule _lines = Items(Text(trim: true, min: 1, max: 220), max: 12);
const Rule _pixels = Number(whole: true, above: 0, max: 4096);

const ApiError _noCard =
    ApiError(404, 'COMPASS_ITEM_NOT_FOUND', 'Compass card not found.');
const ApiError _noGoal = ApiError(404, 'GOAL_NOT_FOUND', 'Goal not found.');
const ApiError _noStep =
    ApiError(404, 'SUBGOAL_NOT_FOUND', 'Sub-goal not found.');
const Json _deleted = <String, Object?>{'deleted': true};

GrowthStore _store(Call c) => GrowthStore(c.db, c.userId, c.now);

int _yearParam(Call c) {
  final year = jsNumber(c.param('year'));
  if (!isGoodYear(year)) {
    throw const ApiError(400, 'INVALID_YEAR', 'Please provide a valid year.');
  }
  return year.toInt();
}

/// The Life Compass, goals and the vision board.
void addCompassRoutes(ApiRoutes routes) {
  _addCards(routes);
  _addGoals(routes);
  _addVision(routes);
}

void _addCards(ApiRoutes routes) {
  routes
    ..get(
      '/compass/items',
      (c) async =>
          ok(<String, Object?>{'items': await _store(c).compassItems()}),
      fail: const ApiError(
          500, 'COMPASS_LIST_ERROR', 'Could not load Life Compass.'),
    )
    ..post(
      '/compass/items',
      (c) async => ok(
        <String, Object?>{'item': await _store(c).createCompassItem(c.body)},
        status: 201,
      ),
      body: Fields(<String, Rule>{
        'lifeArea': _area,
        'dimension': _dimension,
        'title': _cardTitle,
        'description': _description.orElse(''),
        'icon': _icon.orElse('compass'),
      }),
      invalid: (
        code: 'INVALID_COMPASS_ITEM',
        message: 'Please enter a title and life area.',
      ),
      fail: const ApiError(
        500,
        'COMPASS_CREATE_ERROR',
        'Could not save compass card.',
      ),
    )
    ..patch(
      '/compass/items/<id>',
      (c) async => ok(<String, Object?>{
        'item': await _store(c).updateCompassItem(c.param('id'), c.body) ??
            (throw _noCard),
      }),
      body: Fields(<String, Rule>{
        'lifeArea': _area.optional,
        'dimension': _dimension.optional,
        'title': _cardTitle.optional,
        'description': _description.optional,
        'icon': _icon.optional,
      }),
      invalid: (
        code: 'INVALID_COMPASS_UPDATE',
        message: 'Invalid compass update.',
      ),
      fail: const ApiError(
        500,
        'COMPASS_UPDATE_ERROR',
        'Could not update compass card.',
      ),
    )
    ..delete(
      '/compass/items/<id>',
      (c) async => await _store(c).deleteCompassItem(c.param('id'))
          ? ok(_deleted)
          : throw _noCard,
      fail: const ApiError(
        500,
        'COMPASS_DELETE_ERROR',
        'Could not remove compass card.',
      ),
    );
}

void _addGoals(ApiRoutes routes) {
  routes
    ..get(
      '/compass/goals',
      (c) async {
        final store = _store(c);
        final year =
            numberOr(c.query('year'), yearOf(c.today)).clamp(2020, 2100);
        final (goals, items, vision) = await (
          store.goals(year),
          store.compassItems(),
          store.vision(year)
        ).wait;
        return ok(<String, Object?>{
          'year': year,
          'goals': goals,
          'compassItems': items,
          'visionYear': vision,
          'sixAreaSummary': computeSixAreaGoalSummary(
            goals,
            goals.expand((g) => g.rows('subgoals')),
          ),
          'yearDonut': computeYearGoalDonut(goals),
        });
      },
      fail: const ApiError(
          500, 'GOALS_FETCH_ERROR', 'Could not load your goals.'),
    )
    ..post(
      '/compass/goals',
      (c) async => ok(
        <String, Object?>{
          'goal': await _store(c).createGoal(
            <String, Object?>{'year': yearOf(c.today), ...c.body},
          ),
        },
        status: 201,
      ),
      body: Fields(<String, Rule>{
        'title': _goalTitle,
        'lifeArea': _area,
        'year': _year.optional,
        'month': _month.nullable.orElse(null),
        'status': _status.orElse('not_started'),
        'targetDate': dateText().nullable.orElse(null),
      }),
      invalid: (
        code: 'INVALID_GOAL',
        message: 'Please enter a goal title and area of life.',
      ),
      fail: const ApiError(500, 'GOAL_CREATE_ERROR', 'Could not create goal.'),
    )
    ..patch(
      '/compass/goals/<id>',
      (c) async => ok(<String, Object?>{
        'goal': await _store(c).updateGoal(c.param('id'), c.body) ??
            (throw _noGoal),
      }),
      body: Fields(<String, Rule>{
        'title': _goalTitle.optional,
        'lifeArea': _area.optional,
        'year': _year.optional,
        'month': _month.nullish,
        'status': _status.optional,
        'targetDate': dateText().nullish,
      }),
      invalid: (code: 'INVALID_GOAL_UPDATE', message: 'Invalid goal update.'),
      fail: const ApiError(500, 'GOAL_UPDATE_ERROR', 'Could not update goal.'),
    )
    ..delete(
      '/compass/goals/<id>',
      (c) async => await _store(c).deleteGoal(c.param('id'))
          ? ok(_deleted)
          : throw _noGoal,
      fail: const ApiError(500, 'GOAL_DELETE_ERROR', 'Could not delete goal.'),
    )
    ..post(
      '/compass/goals/<goalId>/subgoals',
      (c) async => ok(
        <String, Object?>{
          'subgoal': await _store(c)
                  .createSubgoal(c.param('goalId'), c.body.text('title')) ??
              (throw _noGoal),
        },
        status: 201,
      ),
      body: const Fields(<String, Rule>{'title': _goalTitle}),
      invalid: (
        code: 'INVALID_SUBGOAL',
        message: 'Please enter a sub-goal step.'
      ),
      fail: const ApiError(
          500, 'SUBGOAL_CREATE_ERROR', 'Could not add sub-goal.'),
    )
    ..patch(
      '/compass/subgoals/<id>',
      (c) async {
        final store = _store(c);
        final step = await store.updateSubgoal(c.param('id'), c.body);
        if (step == null) throw _noStep;
        // The goal's status follows its steps.
        final goal = (await store.goals())
            .where((g) => g['id'] == step['goalId'])
            .firstOrNull;
        if (goal != null) {
          final status = computeGoalProgress(
              goal, goal.rows('subgoals'))['suggestedStatus'];
          if (status != goal['status']) {
            await store.updateGoal(
              goal.text('id'),
              <String, Object?>{'status': status},
            );
          }
        }
        return ok(<String, Object?>{'subgoal': step});
      },
      body: Fields(<String, Rule>{
        'title': _goalTitle.optional,
        'completed': const Flag().optional,
      }),
      invalid: (
        code: 'INVALID_SUBGOAL_UPDATE',
        message: 'Invalid sub-goal update.',
      ),
      fail: const ApiError(
          500, 'SUBGOAL_UPDATE_ERROR', 'Could not update sub-goal.'),
    )
    ..delete(
      '/compass/subgoals/<id>',
      (c) async => await _store(c).deleteSubgoal(c.param('id'))
          ? ok(_deleted)
          : throw _noStep,
      fail: const ApiError(
          500, 'SUBGOAL_DELETE_ERROR', 'Could not delete sub-goal.'),
    );
}

void _addVision(ApiRoutes routes) {
  routes
    ..get(
      '/vision/<year>',
      (c) async => ok(<String, Object?>{
        'visionYear':
            await _store(c).vision(numberOr(c.param('year'), yearOf(c.today))),
      }),
      fail: const ApiError(
        500,
        'VISION_FETCH_ERROR',
        'Could not load Word of the Year.',
      ),
    )
    ..put(
      '/vision/<year>',
      (c) async => ok(<String, Object?>{
        'visionYear': await _store(c).saveVision(_yearParam(c), c.body),
      }),
      body: Fields(<String, Rule>{
        'wordOfYear': const Text(max: 80).optional,
        'yearlyFocus': const Text(max: 260).optional,
        'bigVision': _lines.optional,
        'nonNegotiables': _lines.optional,
        'gratitudeIntentions': _lines.optional,
      }),
      invalid: (
        code: 'INVALID_VISION',
        message: 'Please check your yearly focus fields.',
      ),
      fail: const ApiError(
        500,
        'VISION_SAVE_ERROR',
        'Could not save Word of the Year.',
      ),
    )
    // The browser uploads to a private address, then the year points at the
    // photo (ADR-051).
    ..post(
      '/vision/<year>/photo/upload-url',
      (c) async {
        final store = _store(c);
        final key = store.newPhotoKey(_yearParam(c));
        return ok(
          <String, Object?>{
            'storageKey': key,
            'mode': 'signed_url',
            'uploadUrl': await store.photoUploadUrl(key),
          },
          status: 201,
        );
      },
      body: const Fields(<String, Rule>{
        'mimeType': OneOf(<String>['image/webp']),
        'byteSize': Number(whole: true, above: 0, max: 524288),
        'width': _pixels,
        'height': _pixels,
      }),
      invalid: (
        code: 'INVALID_VISION_PHOTO',
        message: 'Use a WebP photo under 500 KB.',
      ),
      fail: const ApiError(
        500,
        'VISION_UPLOAD_ERROR',
        'Could not start the upload. Try again.',
      ),
    )
    ..put(
      '/vision/<year>/photo',
      (c) async {
        final store = _store(c);
        final year = _yearParam(c);
        final key = c.body.text('storageKey');
        if (!store.ownsPhoto(year, key)) {
          throw const ApiError(
            403,
            'INVALID_STORAGE_SCOPE',
            'Storage path does not match your private account folder.',
          );
        }
        return ok(
          <String, Object?>{
            'visionYear': await store.setVisionPhoto(year, key)
          },
        );
      },
      body: const Fields(<String, Rule>{'storageKey': Text(min: 10, max: 200)}),
      invalid: (
        code: 'INVALID_VISION_PHOTO',
        message: 'The photo details are incomplete.',
      ),
      fail: const ApiError(
        500,
        'VISION_SAVE_ERROR',
        'Could not save your vision board. Try again.',
      ),
    );
}
