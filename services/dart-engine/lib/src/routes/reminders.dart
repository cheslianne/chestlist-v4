import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/checkin_store.dart';
import '../data/companion_store.dart';
import '../data/energy_store.dart';
import '../data/planner_store.dart';
import '../data/reminder_store.dart';
import '../data/store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../middleware/internal_auth.dart';
import '../services/push_service.dart';

/// The browsers' own notification services: Chrome, Firefox, Safari and Edge.
final RegExp _pushHost = RegExp(
  r'(^|\.)(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$',
);

/// The server posts to this address, so it may only be a real notification
/// service (ADR-067).
bool isPushServiceUrl(String raw) {
  final url = Uri.tryParse(raw);
  return url != null &&
      url.scheme == 'https' &&
      url.port == 443 &&
      url.userInfo.isEmpty &&
      _pushHost.hasMatch(url.host);
}

bool _isUrl(String raw) {
  final url = Uri.tryParse(raw);
  return url != null &&
      url.hasScheme &&
      (url.host.isNotEmpty || url.path.isNotEmpty);
}

ApiError _failed(String message) =>
    ApiError(500, 'REMINDERS_UNAVAILABLE', message);

void addReminderRoutes(ApiRoutes routes) {
  final services = routes.services;
  final push = PushService(
    config: services.config,
    client: services.client,
    serverDb: services.serverDb,
    now: services.now,
  );
  final runner = _ReminderRun(services, push);
  ReminderStore store(Call c) => ReminderStore(c.db, c.userId, c.now);
  DeviceStore devices(Call c) => DeviceStore(c.serverDb, c.config, c.now);

  routes
    ..get(
      '',
      (c) async {
        final (settings, mine, publicKey) = await (
          store(c).settings(),
          devices(c).of(c.userId),
          softly<String?>(push.publicKey(), null),
        ).wait;
        return ok(<String, Object?>{
          'settings': settings,
          'devices': mine.length,
          'publicKey': publicKey,
        });
      },
      fail: _failed('Could not load reminders right now.'),
    )
    ..put(
      '/settings',
      (c) async => ok(
          <String, Object?>{'settings': await store(c).saveSettings(c.body)}),
      body: const AnyObject(),
      invalid: (
        code: 'INVALID_SETTINGS',
        message: 'Invalid reminder settings.'
      ),
      fail: _failed('Could not save reminders right now.'),
    )
    ..post(
      '/subscribe',
      (c) async {
        await devices(c).add(
          c.userId,
          <String, Object?>{
            'endpoint': c.body['endpoint'],
            'keys': c.body['keys']
          },
          c.body.text('deviceLabel'),
        );
        return ok(const <String, Object?>{'ok': true});
      },
      body: Fields(<String, Rule>{
        'endpoint': const Text(max: 2000, test: isPushServiceUrl),
        'keys': const Fields(<String, Rule>{
          'p256dh': Text(min: 10, max: 200),
          'auth': Text(min: 8, max: 100),
        }),
        'deviceLabel': const Text(max: 60).optional,
      }),
      invalid: (
        code: 'INVALID_SUBSCRIPTION',
        message: 'This device could not be added.',
      ),
      fail: _failed('Could not turn on reminders right now.'),
    )
    ..post(
      '/unsubscribe',
      (c) async {
        await devices(c).remove(c.userId, c.body.text('endpoint'));
        return ok(const <String, Object?>{'ok': true});
      },
      body: const Fields(
          <String, Rule>{'endpoint': Text(max: 2000, test: _isUrl)}),
      invalid: (code: 'INVALID_SUBSCRIPTION', message: 'Invalid device.'),
      fail: _failed('Could not turn off reminders right now.'),
    )
    ..post(
      '/test',
      (c) async {
        final mine = await devices(c).of(c.userId);
        final delivered =
            await runner.sendToAll(devices(c), mine, const <String, Object?>{
          'title': 'Reminders are on 🔔',
          'body':
              'This is how Chestlist will nudge you. Tap to open Chestlist.',
          'url': '/',
          'tag': 'test',
        });
        stdout.writeln(
          '[Chestlist][Reminders] test: $delivered of ${mine.length} devices',
        );
        return ok(
          <String, Object?>{'devices': mine.length, 'delivered': delivered},
        );
      },
      fail: _failed('Could not send a test right now.'),
    )
    ..post(
      '/run',
      (c) async {
        final given = c.request.headers['x-cron-token'] ?? '';
        final expected = await softly(devices(c).cronToken(), null);
        if (expected == null ||
            given.isEmpty ||
            !constantTimeEquals(given, expected)) {
          throw const ApiError(401, 'UNAUTHORIZED', 'Not allowed.');
        }
        return ok(await runner.run(c.now));
      },
      fail: const ApiError(500, 'REMINDERS_RUN_FAILED', 'Reminder run failed.'),
      open: true,
    );
}

/// Sends what is due to everyone. The database's clock calls it every five
/// minutes with a token of its own, so it reads as the server, one person at
/// a time.
class _ReminderRun {
  _ReminderRun(this._services, this._push);

  final Services _services;
  final PushService _push;
  bool _running = false;

  Future<int> sendToAll(
    DeviceStore devices,
    List<({String id, int failures, Json subscription})> targets,
    Json message,
  ) async {
    var delivered = 0;
    for (final device in targets) {
      final result = await _push.send(device.subscription, message);
      if (result == PushResult.sent) {
        delivered += 1;
        await devices.markSent(device.id);
      } else {
        await devices.markFailed(
          device.id,
          device.failures,
          gone: result == PushResult.gone,
        );
      }
    }
    return delivered;
  }

  Future<Json> run(DateTime now) async {
    if (_running) return const <String, Object?>{'skipped': true};
    _running = true;
    var users = 0;
    var reminders = 0;
    var delivered = 0;
    try {
      final devices = DeviceStore(_services.serverDb, _services.config, now);
      for (final userId in await devices.people()) {
        users += 1;
        final (settings, context) = await (
          ReminderStore(_services.serverDb, userId, now).settings(),
          _contextOf(userId, now),
        ).wait;
        final candidates = dueReminders(settings, context, const <String>{});
        final already = await devices.sentKeys(
          userId,
          candidates.map((r) => r.text('key')).toList(),
        );
        final due =
            candidates.where((r) => !already.contains(r['key'])).toList();
        if (due.isEmpty) continue;
        final sent = <String>[];
        for (final reminder in due) {
          // Read each time: a device that failed may be gone by now.
          final count = await sendToAll(
            devices,
            await devices.of(userId),
            <String, Object?>{
              for (final key in const <String>['title', 'body', 'url', 'tag'])
                key: reminder[key],
            },
          );
          delivered += count;
          if (count > 0) sent.add(reminder.text('key'));
        }
        reminders += sent.length;
        await devices.logSent(userId, sent);
      }
      // Counts only, never what a reminder says.
      if (reminders > 0) {
        stdout.writeln(
          '[Chestlist][Reminders] run: $users people, $reminders reminders, '
          '$delivered delivered',
        );
      }
      return <String, Object?>{
        'users': users,
        'reminders': reminders,
        'delivered': delivered,
      };
    } finally {
      _running = false;
    }
  }

  Future<Json> _contextOf(String userId, DateTime now) async {
    final db = _services.serverDb;
    final config = _services.config;
    final store = ReminderStore(db, userId, now);
    final date = manilaDateOf(now);
    final week = getManilaWeekBounds(date);
    final (checkin, plan, debts) = await (
      softly(CheckinStore(db, userId, now, config).checkin(date), null),
      softly<Json?>(PlannerStore(db, userId, now).dayPlan(date), null),
      softly(store.openDebts(), const <Json>[]),
    ).wait;
    var spent = 0;
    int? budget;
    var streak = 0;
    var steps = const <int>[];
    if (week.isSunday) {
      final (spentThisWeek, weekly, profile, logs) = await (
        softly(store.spentBetween(week.weekStart, date), 0),
        softly(store.weeklyBudget(), null),
        softly<Json?>(CompanionStore(db, userId, now, db).profile(), null),
        softly(
          EnergyStore(db, userId, now, config).logs(week.weekStart, date),
          const <Json>[],
        ),
      ).wait;
      spent = spentThisWeek;
      budget = weekly;
      streak = profile?.whole('currentStreak') ?? 0;
      steps = <int>[
        for (final log in logs)
          if (log['steps'] != null) log.whole('steps'),
      ];
    }
    final goal = plan?.whole('hydrationTarget') ?? 0;
    return <String, Object?>{
      'date': date,
      'minutesNow': manilaMinuteOfDay(now),
      'weekday': weekdayOf(date),
      'morningDone': checkin?['morningDoneAt'] != null,
      'nightDone': checkin?['nightDoneAt'] != null,
      'waterCups': plan?.whole('hydrationCups') ?? 0,
      'waterGoal': goal == 0 ? 8 : goal,
      'debts': debts,
      'week': <String, Object?>{
        'spentCentavos': spent,
        'budgetCentavos': budget,
        'checkinStreak': streak,
        'steps': steps.isEmpty ? null : steps.reduce((a, b) => a + b),
      },
    };
  }
}
