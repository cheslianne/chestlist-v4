import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/checkin_store.dart';
import '../data/companion_store.dart';
import '../data/energy_store.dart';
import '../data/health_link_store.dart';
import '../data/planner_store.dart';
import '../data/store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../services/ai_json_service.dart';
import '../services/energy_coach.dart';
import '../services/fitness_service.dart';

const int _maxScreenshotBytes = 3 * 1024 * 1024;
const String _webhookPath = '/api/v1/energy-cycle/health-sync';

const Rule _dayMinutes = Number(whole: true, min: 0, max: 1440);
const Rule _score = Number(whole: true, min: 0, max: 100);
final Rule _date = dateText();
final Rule _clock = Text(pattern: RegExp(r'^([01]\d|2[0-3]):[0-5]\d$'));

final Map<String, Rule> _measured = <String, Rule>{
  'sleepMinutes': _dayMinutes.nullish,
  'bedtime': _clock.nullish,
  'wakeTime': _clock.nullish,
  'sleepScore': _score.nullish,
  'sleepStages': Fields(<String, Rule>{
    for (final stage in const <String>[
      'deepMin',
      'lightMin',
      'remMin',
      'awakeMin'
    ])
      stage: _dayMinutes.optional,
  }).nullish,
  'restingHr': const Number(whole: true, min: 30, max: 220).nullish,
  'stressScore': _score.nullish,
  'steps': const Number(whole: true, min: 0, max: 200000).nullish,
};

final Rule _dayBody = Fields(<String, Rule>{
  ..._measured,
  'energyLevel': const OneOf(<String>['rest', '30', '50', '100']).nullish,
  'mood': const OneOf(canonicalMoods).nullish,
  'weather': const OneOf(weatherOptions).nullish,
  'moodReflection': const Text(max: 600).optional,
  'source': const OneOf(
    <String>['manual', 'huawei_screenshot', 'webhook', 'huawei_api'],
  ).optional,
});

final Rule _webhookBody =
    Fields(<String, Rule>{'logDate': _date.optional, ..._measured});

final Rule _cycleSettingsBody = Fields(<String, Rule>{
  'trackingEnabled': const Flag(),
  'avgCycleLength': const Number(whole: true, min: 20, max: 45).optional,
  'avgPeriodLength': const Number(whole: true, min: 2, max: 10).optional,
  'consentAccepted': const Flag().optional,
});

final Rule _periodBody = Fields(
  <String, Rule>{
    'periodStartDate': _date,
    'periodEndDate': _date.nullish,
    'notes': const Text(max: 500).optional,
  },
  check: (period) {
    final end = period.filled('periodEndDate');
    return end == null || end.compareTo(period.text('periodStartDate')) >= 0;
  },
  checkMessage: 'Period end date must be on or after the start date.',
);

EnergyStore _energy(Call c) => EnergyStore(c.db, c.userId, c.now, c.config);
CompanionStore _companion(Call c) =>
    CompanionStore(c.db, c.userId, c.now, c.serverDb);

/// Moods from the night check-ins, by day (ADR-034).
Future<Map<String, List<String>>> _checkinMoods(
        Call c, String from, String to) async =>
    checkinMoodLabelsByDate(
      await softly(
        CheckinStore(c.db, c.userId, c.now, c.config).checkins(from, to),
        const <Json>[],
      ),
    );

List<Json> _calendar(String date, Cycle cycle) => buildCycleCalendarMap(
      int.parse(date.substring(0, 4)),
      int.parse(date.substring(5, 7)),
      cycle.settings,
      cycle.logs,
    );

void addEnergyCycleRoutes(ApiRoutes routes) {
  _addDays(routes);
  _addCycle(routes);
  _addHuaweiFiles(routes);
  _addCoach(routes);
  _addHealthSync(routes);
}

void _addDays(ApiRoutes routes) {
  routes
    ..get(
      '/dashboard',
      (c) async {
        final asked = c.query('date')?.trim() ?? '';
        final date = isoDateOnly.hasMatch(asked) ? asked : c.today;
        final from = addCalendarDays(date, -29);
        final store = _energy(c);
        final (log, recent, cycle, plan, report, fitness, moods) = await (
          store.log(date),
          store.logs(from, date),
          store.cycle(),
          store.latestInsight('day_plan'),
          store.latestInsight('pattern_report'),
          softly<Json?>(fitnessDashboard(store, _companion(c), c.today), null),
          _checkinMoods(c, from, date),
        ).wait;
        final sleep = log?.numOrNull('sleepMinutes');
        return ok(<String, Object?>{
          'date': date,
          'dailyLog': log,
          'sleepQuality': classifySleepQuality(sleep),
          'recommendedCapacityMinutes': dayCapacity(
            cycle,
            date,
            energyLevel: log?['energyLevel'],
            sleepMinutes: sleep,
          ),
          'cycleSettings': cycle.settings,
          'cycleStatus': computeCycleStatus(date, cycle.settings, cycle.logs),
          'cycleLogs': cycle.logs,
          'cycleCalendar': _calendar(date, cycle),
          'recentLogs': recent,
          'patternStats': computePersonalPatternStats(recent, moods),
          'todayCheckinMoods': moods[date] ?? const <String>[],
          'moodsByDate': moods,
          'latestDayPlan': plan,
          'latestPatternReport': report,
          'fitness': fitness,
          'disclaimer': cycleNonMedicalDisclaimer,
        });
      },
      fail: const ApiError(
        500,
        'ENERGY_DASHBOARD_ERROR',
        'Could not load Energy & Cycle right now. Please try again.',
      ),
    )
    ..put(
      '/daily/<date>',
      (c) async {
        final date = c.param('date');
        final store = _energy(c);
        final (log, cycle) = await (store.log(date), store.cycle()).wait;
        final day = <String, Object?>{...?log, ...c.body};
        final capacity = dayCapacity(
          cycle,
          date,
          energyLevel: day['energyLevel'],
          sleepMinutes: day.numOrNull('sleepMinutes'),
        );
        final saved = await store.saveLog(
          date,
          <String, Object?>{...c.body, 'recommendedCapacityMinutes': capacity},
        );
        return ok(<String, Object?>{
          'dailyLog': saved,
          'sleepQuality': classifySleepQuality(saved.numOrNull('sleepMinutes')),
          'recommendedCapacityMinutes': capacity,
        });
      },
      before: (c) {
        if (!isoDateOnly.hasMatch(c.param('date'))) {
          throw const ApiError(
            400,
            'INVALID_DATE',
            'Please use a valid YYYY-MM-DD date.',
          );
        }
      },
      body: _dayBody,
      invalid: (
        code: 'INVALID_INPUT',
        message:
            'Please check your sleep, energy, or mood values and try again.',
      ),
      fail: const ApiError(
        500,
        'ENERGY_SAVE_ERROR',
        'Could not save your Energy & Cycle check-in.',
      ),
    )
    ..get(
      '/fitness',
      (c) async =>
          ok(await fitnessDashboard(_energy(c), _companion(c), c.today)),
      fail: const ApiError(
        500,
        'FITNESS_LOAD_ERROR',
        'Could not load your walking streak right now.',
      ),
    )
    ..put(
      '/fitness/settings',
      (c) async {
        final store = _energy(c);
        await store.saveStepGoal(c.body.whole('dailyStepGoal'));
        return ok(await fitnessDashboard(store, _companion(c), c.today));
      },
      body: const Fields(<String, Rule>{
        'dailyStepGoal':
            Number(whole: true, min: minDailyStepGoal, max: maxDailyStepGoal),
      }),
      invalid: (
        code: 'INVALID_STEP_GOAL',
        message:
            'Choose a daily step goal between ${groupThousands(minDailyStepGoal)} '
                'and ${groupThousands(maxDailyStepGoal)}.',
      ),
      fail: const ApiError(
        500,
        'FITNESS_SETTINGS_ERROR',
        'Could not save your step goal right now.',
      ),
    );
}

/// Period tracking: off until the person agrees to it (RA 10173).
void _addCycle(ApiRoutes routes) {
  routes
    ..get(
      '/cycle/settings',
      (c) async => ok(<String, Object?>{
        'settings': await _energy(c).cycleSettings(),
        'disclaimer': cycleNonMedicalDisclaimer,
      }),
      fail: const ApiError(
        500,
        'CYCLE_SETTINGS_ERROR',
        'Could not load cycle settings.',
      ),
    )
    ..put(
      '/cycle/settings',
      (c) async {
        final store = _energy(c);
        final before = await store.cycleSettings();
        final agreedAt = before['consentAcceptedAt'] ??
            (c.body.flag('consentAccepted') ? c.nowIso : null);
        if (c.body.flag('trackingEnabled') && agreedAt == null) {
          throw const ApiError(
            400,
            'CONSENT_REQUIRED',
            'Please review and accept the privacy consent before turning on menstrual cycle tracking.',
          );
        }
        final saved = await store.saveCycleSettings(<String, Object?>{
          'trackingEnabled': c.body['trackingEnabled'],
          'avgCycleLength': clampCycleLength(
            (c.body['avgCycleLength'] ?? before['avgCycleLength']) as num?,
          ),
          'avgPeriodLength': clampPeriodLength(
            (c.body['avgPeriodLength'] ?? before['avgPeriodLength']) as num?,
          ),
          'consentAcceptedAt': agreedAt,
        });
        return ok(<String, Object?>{
          'settings': saved,
          'cycleStatus':
              computeCycleStatus(c.today, saved, await store.cycleLogs()),
          'disclaimer': cycleNonMedicalDisclaimer,
        });
      },
      body: _cycleSettingsBody,
      invalid: (
        code: 'INVALID_CYCLE_SETTINGS',
        message: 'Cycle length must be 20–45 days and period length 2–10 days.',
      ),
      fail: const ApiError(
        500,
        'CYCLE_SETTINGS_SAVE_ERROR',
        'Could not save cycle settings.',
      ),
    )
    ..get(
      '/cycle/logs',
      (c) async {
        final cycle = await _energy(c).cycle();
        return ok(<String, Object?>{
          'logs': cycle.logs,
          'cycleStatus':
              computeCycleStatus(c.today, cycle.settings, cycle.logs),
          'cycleCalendar': _calendar(c.today, cycle),
        });
      },
      fail:
          const ApiError(500, 'CYCLE_LOGS_ERROR', 'Could not load cycle logs.'),
    )
    ..post(
      '/cycle/logs',
      (c) async {
        final store = _energy(c);
        final settings = await store.cycleSettings();
        if (!settings.flag('trackingEnabled')) {
          throw const ApiError(
            403,
            'CYCLE_TRACKING_DISABLED',
            'Turn on menstrual cycle tracking first before logging period dates.',
          );
        }
        final log = await store.saveCycleLog(c.body);
        return ok(
          <String, Object?>{
            'log': log,
            'cycleStatus':
                computeCycleStatus(c.today, settings, await store.cycleLogs()),
          },
          status: 201,
        );
      },
      body: _periodBody,
      invalid: (code: 'INVALID_CYCLE_LOG', message: null),
      fail: const ApiError(
          500, 'CYCLE_LOG_SAVE_ERROR', 'Could not save period log.'),
    )
    ..delete(
      '/cycle/logs/<id>',
      (c) async => await _energy(c).deleteCycleLog(c.param('id'))
          ? ok(const <String, Object?>{'deleted': true})
          : throw const ApiError(
              404,
              'CYCLE_LOG_NOT_FOUND',
              'Period log not found.',
            ),
      fail: const ApiError(
        500,
        'CYCLE_LOG_DELETE_ERROR',
        'Could not remove period log.',
      ),
    );
}

void _addHuaweiFiles(ApiRoutes routes) {
  final services = routes.services;
  final coach = EnergyCoach(
      AiJsonService(config: services.config, client: services.client));

  routes
    ..post(
      '/import-huawei-screenshot',
      (c) async {
        final bytes = decodePhoto(c.body.text('imageBase64'));
        try {
          if (bytes.length < 16 || bytes.length > _maxScreenshotBytes) {
            throw const ApiError(
              413,
              'SCREENSHOT_TOO_LARGE',
              'Please upload a screenshot smaller than 3 MB.',
            );
          }
          final mime = detectImageMime(bytes);
          if (mime == null) {
            throw const ApiError(
              400,
              'INVALID_IMAGE_FORMAT',
              'Only real JPEG, PNG, or WebP screenshots are accepted.',
            );
          }
          final proposal = await coach.readSleep((bytes: bytes, mime: mime));
          if (proposal == null) {
            throw const ApiError(
              422,
              'UNREADABLE_SCREENSHOT',
              'We could not read sleep hours from that screenshot. Try the Huawei Health Sleep summary screen or enter your hours manually.',
            );
          }
          return ok(<String, Object?>{
            'proposal': proposal,
            'disclaimer': cycleNonMedicalDisclaimer,
          });
        } on AiNotConfigured {
          throw const ApiError(
            503,
            'AI_UNAVAILABLE',
            'Screenshot reader is not connected right now — you can enter your sleep hours directly below.',
          );
        } finally {
          // The photo leaves memory as soon as it is read.
          bytes.fillRange(0, bytes.length, 0);
        }
      },
      body: const Fields(
        <String, Rule>{'imageBase64': Text(min: 16, max: 5200000)},
      ),
      invalid: (
        code: 'INVALID_SCREENSHOT_PAYLOAD',
        message:
            'Please choose a clear JPEG, PNG, or WebP screenshot up to 3 MB.',
      ),
      fail: const ApiError(
        502,
        'SCREENSHOT_EXTRACT_FAILED',
        'Could not read the screenshot right now. Please try again or enter hours manually.',
      ),
      ai: true,
    )
    ..post(
      '/import-huawei-json',
      (c) async {
        final sent = c.body['body'];
        final export = sent is Map && sent.containsKey('exportData')
            ? sent['exportData']
            : sent;
        final (:days, :activities) = parseHuaweiImport(export);
        if (days.isEmpty && activities.isEmpty) {
          throw const ApiError(
            400,
            'NO_HUAWEI_RECORDS_FOUND',
            'We could not find steps, sleep, heart rate, stress, or workouts in that file. Choose the HUAWEI_HEALTH ZIP from your Huawei data download.',
          );
        }
        final store = _energy(c);
        final dates = days.map((d) => d.text('logDate')).toList()..sort();
        final cycle = await store.cycleOrNone();
        final saved = <String, Json>{
          if (dates.isNotEmpty)
            for (final log in await store.logs(dates.first, dates.last))
              log.text('logDate'): log,
        };
        return ok(<String, Object?>{
          'importedCount': await store.saveLogs(<Json>[
            for (final day in days)
              <String, Object?>{
                ...watchDay(day, saved[day['logDate']], cycle),
                'source': 'huawei_api',
              },
          ]),
          'activitiesImported':
              await store.saveActivities(activities, 'huawei_export'),
          'latestDate': dates.lastOrNull,
          'earliestDate': dates.firstOrNull,
          'dates': dates.reversed.toList(),
        });
      },
      body: const Whole(),
      fail: const ApiError(
        500,
        'HUAWEI_JSON_IMPORT_ERROR',
        'Could not save imported Huawei Health records right now.',
      ),
    );
}

void _addCoach(ApiRoutes routes) {
  final services = routes.services;
  final coach = EnergyCoach(
      AiJsonService(config: services.config, client: services.client));

  routes
    ..post(
      '/day-plan',
      (c) async {
        final date = c.body.filled('date') ?? c.today;
        final store = _energy(c);
        final (log, cycle, tasks) = await (
          softly(store.log(date), null),
          store.cycleOrNone(),
          softly(PlannerStore(c.db, c.userId, c.now).tasks(), const <Json>[]),
        ).wait;
        final open = tasks.where((t) => t['status'] != 'done').toList();
        final status = computeCycleStatus(date, cycle.settings, cycle.logs);
        final plan = await coach.wordDayPlan(
          buildDeterministicDayPlan(
            date: date,
            energyLevel: log?.textOrNull('energyLevel'),
            sleepMinutes: log?.numOrNull('sleepMinutes'),
            cyclePhase: status.textOrNull('phase'),
            cycleDay: status.numOrNull('cycleDay')?.toInt(),
            discreteMode: c.body.flag('discreteMode'),
            tasks: open,
          ),
          open,
        );
        await softly(store.saveInsight('day_plan', date, date, plan), null);
        return ok(<String, Object?>{'plan': plan});
      },
      body: Fields(<String, Rule>{
        'date': _date.optional,
        'discreteMode': const Flag().orElse(false),
      }),
      invalid: (
        code: 'INVALID_REQUEST',
        message: 'Please pass a valid YYYY-MM-DD date.',
      ),
      fail: const ApiError(
        500,
        'DAY_PLAN_ERROR',
        'Could not prepare today’s gentle plan. Please try again.',
      ),
      ai: true,
    )
    ..post(
      '/patterns',
      (c) async {
        final days = c.body.whole('days');
        final to = c.body.filled('endDate') ?? c.today;
        final from = addCalendarDays(to, 1 - days);
        final store = _energy(c);
        final (logs, cycle, moods) = await (
          softly(store.logs(from, to), const <Json>[]),
          store.cycleOrNone(),
          _checkinMoods(c, from, to),
        ).wait;
        final stats = computePersonalPatternStats(logs, moods);
        final tracked = stats.whole('daysTracked');
        final tracksCycle = cycle.settings.flag('trackingEnabled');
        var report = <String, Object?>{
          'windowStart': from,
          'windowEnd': to,
          for (final key in const <String>[
            'daysTracked',
            'avgSleepMinutes',
            'topMood',
            'topWeather',
            'moodCounts',
            'weatherCounts',
          ])
            key: stats[key],
          'summary': tracked >= 3
              ? 'Across $tracked check-in days, your rhythm looks clearest when sleep stays near 7–9 hours.'
              : 'Keep checking in for a few more days — your sleep, energy, and mood patterns will bloom here automatically.',
          'observations': stats['highlights'],
          'gentleSuggestions': const <String>[
            'Protect lighter days (Rest or 30%) for 1 small essential so your weekly momentum stays calm.',
            'Try logging your bedtime or importing a Huawei Health sleep screenshot right after waking up.',
          ],
          'source': 'deterministic',
          'disclaimer': cycleNonMedicalDisclaimer,
        };
        if (logs.length >= 2) {
          report = await coach.wordPatterns(report, <String, Object?>{
            'windowDays': days,
            for (final key in const <String>[
              'daysTracked',
              'avgSleepMinutes',
              'sweetSpotSleepDays',
              'topMood',
              'topWeather',
              'highEnergyDaysCount',
              'restDaysCount',
            ])
              key: stats[key],
            'cycleTrackingEnabled': tracksCycle,
            'loggedPeriodsCount': tracksCycle ? cycle.logs.length : 0,
          });
        }
        await softly(
            store.saveInsight('pattern_report', from, to, report), null);
        return ok(<String, Object?>{'report': report});
      },
      body: Fields(<String, Rule>{
        'days': const Number(whole: true, min: 14, max: 60).orElse(30),
        'endDate': _date.optional,
      }),
      invalid: (
        code: 'INVALID_PATTERN_WINDOW',
        message: 'Choose a pattern window between 14 and 60 days.',
      ),
      fail: const ApiError(
        500,
        'PATTERN_INSIGHTS_ERROR',
        'Could not generate pattern insights right now.',
      ),
      ai: true,
    );
}

/// Health data sent by an Android automation app (ADR-018). It holds a token
/// of its own instead of a session, so these days are saved as the server.
void _addHealthSync(ApiRoutes routes) {
  HealthSyncTokenStore tokens(Call c) =>
      HealthSyncTokenStore(c.serverDb, c.userId, c.now);
  Json status(Json? token) => <String, Object?>{
        'configured': token != null,
        'tokenPrefix': token?['tokenPrefix'],
        'lastSyncedAt': token?['lastSyncedAt'],
        'webhookPath': _webhookPath,
      };

  routes
    ..get(
      '/health-sync/status',
      (c) async => ok(status(await tokens(c).current())),
      fail: const ApiError(
        500,
        'HEALTH_SYNC_STATUS_ERROR',
        'Could not check your Android sync status right now.',
      ),
    )
    ..post(
      '/health-sync/token',
      (c) async => ok(
        <String, Object?>{
          ...await tokens(c).create(),
          'webhookPath': _webhookPath
        },
        status: 201,
      ),
      fail: const ApiError(
        500,
        'HEALTH_SYNC_TOKEN_ERROR',
        'Could not generate a sync token right now.',
      ),
    )
    ..delete(
      '/health-sync/token',
      (c) async {
        await tokens(c).revoke();
        return ok(status(null));
      },
      fail: const ApiError(
        500,
        'HEALTH_SYNC_REVOKE_ERROR',
        'Could not revoke your sync token right now.',
      ),
    )
    ..post(
      '/health-sync',
      (c) async {
        final userId =
            await HealthSyncTokenStore.ownerOf(c.serverDb, _syncToken(c));
        if (userId == null) {
          throw const ApiError(
            401,
            'HEALTH_SYNC_UNAUTHORIZED',
            'Health sync token is invalid or has been revoked.',
          );
        }
        final date = c.body.filled('logDate') ?? c.today;
        final store = EnergyStore(c.serverDb, userId, c.now, c.config);
        final (log, cycle) = await (store.log(date), store.cycle()).wait;
        final saved = await store.saveLog(date, <String, Object?>{
          ...c.body,
          'recommendedCapacityMinutes': dayCapacity(
            cycle,
            date,
            energyLevel: log?['energyLevel'],
            sleepMinutes:
                <String, Object?>{...?log, ...c.body}.numOrNull('sleepMinutes'),
          ),
          'source': 'webhook',
        });
        await HealthSyncTokenStore(c.serverDb, userId, c.now).markSynced();
        return ok(<String, Object?>{
          'synced': true,
          for (final key in const <String>[
            'logDate',
            'source',
            'recommendedCapacityMinutes',
          ])
            key: saved[key],
        });
      },
      before: (c) {
        final length = _syncToken(c).length;
        if (length < 16 || length > 128) {
          throw const ApiError(
            401,
            'HEALTH_SYNC_UNAUTHORIZED',
            'Valid X-Health-Sync-Token header is required.',
          );
        }
      },
      body: _webhookBody,
      invalid: (
        code: 'INVALID_HEALTH_SYNC_PAYLOAD',
        message: 'Health sync payload contains out-of-range or invalid values.',
      ),
      fail: const ApiError(
        500,
        'HEALTH_SYNC_SAVE_ERROR',
        'Could not save synced health data right now.',
      ),
      open: true,
      ai: true,
    );
}

String _syncToken(Call c) => c.request.headers['x-health-sync-token'] ?? '';
