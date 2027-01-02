import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/checkin_store.dart';
import '../data/energy_store.dart';
import '../data/reminder_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import 'extras.dart';

/// The first year any part of Chestlist accepts.
const int _firstYear = 2020;

/// The part of "Export my data" only the server can read. The diary is left out
/// because it stays behind its PIN (ADR-006), and so are login tokens, the
/// calendar link and push addresses: they are keys, not the person's records.
///
/// One failed read fails it all, because a file with a part missing would look
/// complete.
void addExportRoutes(ApiRoutes routes) {
  routes.get(
    '',
    (c) async {
      final checkins = CheckinStore(c.db, c.userId, c.now, c.config);
      final energy = EnergyStore(c.db, c.userId, c.now, c.config);
      final extras = extrasStore(c);

      // A year at a time, because one answer stops at 1,000 rows. A letter can
      // already be written for next year.
      Future<List<Json>> everyYear(
        Future<List<Json>> Function(String from, String to) read,
      ) async =>
          <Json>[
            for (var year = _firstYear; year <= _thisYear(c) + 1; year += 1)
              ...await read('$year-01-01', '$year-12-31'),
          ];

      final (
        days,
        movement,
        workouts,
        letters,
        cycle,
        stepGoal,
        achievements,
        cravings,
        reminders,
      ) = await (
        everyYear(checkins.checkins),
        everyYear(energy.movement),
        everyYear(energy.activities),
        extras.letters(),
        energy.cycle(),
        energy.stepGoal(),
        extras.achievements(),
        extras.cravings(),
        ReminderStore(c.db, c.userId, c.now).settings(),
      ).wait;
      return ok(<String, Object?>{
        'checkins': days,
        'movement': movement,
        'workouts': workouts,
        'letters': <Json>[
          for (final letter in letters)
            <String, Object?>{
              'year': letter.year,
              // A sealed letter stays sealed until its date, here too (ADR-032).
              if (c.today.compareTo(letter.opensOn) >= 0)
                'body': letter.body
              else ...const <String, Object?>{'body': null, 'isSealed': true},
              'writtenOn': letter.writtenOn,
              'opensOn': letter.opensOn,
            },
        ],
        'cycleLogs': cycle.logs,
        'cycleSettings': cycle.settings,
        'stepGoal': <String, Object?>{'dailyStepGoal': stepGoal},
        'achievements': achievements,
        'cravings': cravings,
        'reminders': reminders,
      }).change(headers: const <String, String>{'cache-control': 'no-store'});
    },
    fail: const ApiError(
      500,
      'EXPORT_ERROR',
      'Could not prepare your export. Please try again.',
    ),
  );
}

int _thisYear(Call c) => int.parse(c.today.substring(0, 4));
