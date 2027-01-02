import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/energy_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';

const int _monthDays = 30;

/// The longest gap one sync fills.
const int _maxDays = 365;
const Duration _autoPause = Duration(minutes: 15);

class _KeyRefused implements Exception {
  const _KeyRefused();
}

/// Huawei sleep, heart rate, steps and workouts by way of Intervals.icu
/// (ADR-069). The key opens one person's health data, so it only ever serves
/// that person's account.
void addIntervalsRoutes(ApiRoutes routes) {
  final services = routes.services;
  final config = services.config;
  // Kept in memory: a restart only means one extra sync.
  final syncedAt = <String, DateTime>{};
  final triedAt = <String, DateTime>{};

  bool isOwner(Call c) =>
      config.intervalsApiKey.isNotEmpty &&
      config.intervalsUserEmail.isNotEmpty &&
      c.email.trim().toLowerCase() == config.intervalsUserEmail;

  Future<Object?> read(String what, String from, String to) async {
    final response = await services.client.get(
      Uri.https('intervals.icu', '/api/v1/athlete/0/$what', <String, String>{
        'oldest': from,
        'newest': to,
      }),
      headers: <String, String>{
        'authorization':
            'Basic ${base64.encode(utf8.encode('API_KEY:${config.intervalsApiKey}'))}',
      },
    ).timeout(const Duration(seconds: 15));
    if (response.statusCode == 401 || response.statusCode == 403) {
      throw const _KeyRefused();
    }
    if (response.statusCode ~/ 100 != 2) {
      throw HttpException('Intervals.icu $what: ${response.statusCode}');
    }
    return decodeJson(utf8.decode(response.bodyBytes));
  }

  routes
    ..get(
      '/status',
      (c) => ok(<String, Object?>{
        'connected': isOwner(c),
        'lastSyncedAt': switch (syncedAt[c.userId]) {
          final DateTime at => isoMillis(at),
          null => null,
        },
      }),
    )
    ..post(
      '/sync',
      (c) async {
        if (!isOwner(c)) {
          throw const ApiError(
            400,
            'INTERVALS_NOT_CONNECTED',
            'Intervals.icu is not set up for this account.',
          );
        }
        final tried = triedAt[c.userId];
        if (c.body.flag('auto') &&
            tried != null &&
            c.now.difference(tried) < _autoPause) {
          return ok(const <String, Object?>{
            'skipped': true,
            'daysUpdated': 0,
            'workoutsAdded': 0,
          });
        }
        triedAt[c.userId] = c.now;

        final store = EnergyStore(c.db, c.userId, c.now, config);
        final today = c.today;
        final month = addCalendarDays(today, 1 - _monthDays);
        final yearAgo = addCalendarDays(today, 1 - _maxDays);
        final newest = (await store.stepHistory(yearAgo, today))
                .lastOrNull
                ?.text('date') ??
            yearAgo;
        final from = newest.compareTo(month) < 0 ? newest : month;
        try {
          final days =
              parseIntervalsWellness(await read('wellness', from, today));
          final (logs, cycle) =
              await (store.logs(from, today), store.cycle()).wait;
          final saved = <String, Json>{
            for (final l in logs) l.text('logDate'): l
          };
          final changes = <Json>[
            for (final day in days)
              if (day.text('logDate').compareTo(from) >= 0 &&
                  day.text('logDate').compareTo(today) <= 0)
                if (mergeIntervalsDay(day, saved[day['logDate']])
                    case final Json patch)
                  watchDay(
                    <String, Object?>{'logDate': day['logDate'], ...patch},
                    saved[day['logDate']],
                    cycle,
                  ),
          ];
          await store.saveLogs(changes);

          // Workouts are a bonus: the sleep and steps above stay saved.
          var workouts = 0;
          try {
            final found =
                parseIntervalsActivities(await read('activities', from, today));
            workouts = await store.saveActivities(
              newWorkouts(
                found,
                await store.activities(
                  addCalendarDays(from, -1),
                  addCalendarDays(today, 1),
                ),
              ),
              'huawei_api',
            );
          } on Exception {
            stderr.writeln('[intervals-sync] workouts skipped this run');
          }
          syncedAt[c.userId] = c.now;
          // Counts only (SECURITY.md §7).
          stdout.writeln(
            '[intervals-sync] days ${changes.length}, workouts $workouts',
          );
          return ok(<String, Object?>{
            'skipped': false,
            'daysUpdated': changes.length,
            'workoutsAdded': workouts,
          });
        } on _KeyRefused {
          throw const ApiError(
            502,
            'INTERVALS_KEY_REFUSED',
            'Intervals.icu did not accept the API key. Check INTERVALS_API_KEY in Render.',
          );
        }
      },
      body: Fields(<String, Rule>{'auto': const Flag().optional}),
      invalid: (
        code: 'VALIDATION_ERROR',
        message: 'That sync request was not valid.',
      ),
      fail: const ApiError(
        502,
        'INTERVALS_SYNC_ERROR',
        'Could not reach Intervals.icu right now. Try again shortly.',
      ),
    );
}
