import 'dart:io';
import 'dart:math';

import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/energy_store.dart';
import '../data/health_link_store.dart';
import '../http/json.dart';
import 'huawei_cloud.dart';

const int _usualDays = 3;
const int _maxCatchUpDays = 30;
const Duration _autoPause = Duration(minutes: 15);

/// After Huawei refuses the app itself, automatic syncs wait this long.
const Duration _refusedPause = Duration(hours: 6);

const int _dayMs = 24 * 60 * 60 * 1000;

int _dayStartMs(String date) =>
    parseCalendarDate(date).subtract(manilaOffset).millisecondsSinceEpoch;

bool _before(String a, String b) => a.compareTo(b) < 0;
String _later(String a, String b) => _before(a, b) ? b : a;

/// Copies steps, sleep, workouts and movement from Huawei Health.
class HuaweiSyncService {
  HuaweiSyncService(this.cloud);

  final HuaweiCloud cloud;

  /// When Huawei last refused the app, per person. A restart only means one
  /// extra try.
  final Map<String, DateTime> _refusedAt = <String, DateTime>{};
  bool _describedSamples = false;
  bool _describedWorkouts = false;

  void forgetRefusal(String userId) => _refusedAt.remove(userId);

  Future<Json> sync({
    required HuaweiLinkStore links,
    required EnergyStore energy,
    required String endDate,
    int? days,
    bool auto = false,
  }) async {
    final now = links.now;
    final userId = links.userId;
    final link = await links.link();
    if (link == null ||
        link['status'] != 'connected' ||
        link.filled('accessToken') == null) {
      throw const ApiError(
        400,
        'HUAWEI_NOT_CONNECTED',
        'Connect your Huawei Health account first before syncing.',
      );
    }
    final lastSync = DateTime.tryParse(link.text('lastSyncedAt'));
    bool recent(DateTime? at, Duration pause) =>
        at != null && now.difference(at) < pause;
    if (auto &&
        (recent(_refusedAt[userId], _refusedPause) ||
            recent(lastSync, _autoPause))) {
      return <String, Object?>{
        'synced': false,
        'skipped': true,
        'syncedDates': const <String>[],
        'logDate': endDate,
      };
    }

    final connectedAt = DateTime.tryParse(link.text('connectedAt')) ??
        DateTime.fromMillisecondsSinceEpoch(0);
    final connectedDate = manilaDateOf(connectedAt);
    // Huawei refuses any time before the sign-in (ADR-068).
    final startDate = _later(
        await _startDate(energy, endDate, days, lastSync), connectedDate);
    final token = await _freshToken(links, link);
    try {
      final result = await _copy(
        energy,
        token,
        startDate: startDate,
        endDate: endDate,
        connectedAt: connectedAt,
      );
      await links.markSynced();
      _refusedAt.remove(userId);
      return result;
    } on HuaweiSignedOut {
      try {
        await links.askToReconnect();
      } on Exception {
        // The next sync finds the same answer.
      }
      throw const ApiError(
        401,
        'HUAWEI_RECONNECT_REQUIRED',
        'Huawei Health asked you to sign in again. Please reconnect.',
      );
    } on HuaweiNotApproved {
      _refusedAt[userId] = now;
      throw const ApiError(
        403,
        'HUAWEI_ACCESS_PENDING',
        "Huawei hasn't approved Chestlist's Health Kit access yet. After the approval email arrives, disconnect and connect again here to start syncing.",
      );
    }
  }

  /// [days] when asked for. Otherwise from the last sync, or on the first sync
  /// from the newest day with steps: at least 3 days and at most 30.
  Future<String> _startDate(
    EnergyStore energy,
    String endDate,
    int? days,
    DateTime? lastSync,
  ) async {
    final usual = addCalendarDays(endDate, 1 - (days ?? _usualDays));
    if (days != null) return usual;
    final floor = addCalendarDays(endDate, 1 - _maxCatchUpDays);
    final from = lastSync != null
        ? manilaDateOf(lastSync)
        : (await energy.stepHistory(floor, endDate))
            .lastOrNull
            ?.textOrNull('date');
    return from == null || !_before(from, usual) ? usual : _later(from, floor);
  }

  Future<String> _freshToken(HuaweiLinkStore links, Json link) async {
    final expires = DateTime.tryParse(link.text('tokenExpiresAt'));
    if (expires == null || expires.isAfter(links.now)) {
      return link.text('accessToken');
    }
    Future<Never> reconnect(String message) async {
      await links.askToReconnect();
      throw ApiError(401, 'HUAWEI_RECONNECT_REQUIRED', message);
    }

    final refreshToken = link.filled('refreshToken');
    if (refreshToken == null) {
      return reconnect('Your Huawei Health session expired. Please reconnect.');
    }
    try {
      final tokens = await cloud.refresh(refreshToken, links.now);
      await links.saveTokens(tokens);
      return tokens.text('accessToken');
    } on Exception {
      return reconnect(
          'Could not refresh Huawei Health access. Please reconnect.');
    }
  }

  Future<Json> _copy(
    EnergyStore energy,
    String token, {
    required String startDate,
    required String endDate,
    required DateTime connectedAt,
  }) async {
    final nowMs = energy.now.millisecondsSinceEpoch;
    final connectedMs = connectedAt.millisecondsSinceEpoch;
    final connectedDate = manilaDateOf(connectedAt);
    final endMs = min(_dayStartMs(endDate) + _dayMs - 1, nowMs);
    List<Json> inWindow(List<Json> days) => days
        .where((d) =>
            !_before(d.text('logDate'), startDate) &&
            !_before(endDate, d.text('logDate')))
        .toList();

    final payloads = <Object?>[];
    for (var date = startDate;
        !_before(endDate, date);
        date = addCalendarDays(date, 1)) {
      final dayStart = _dayStartMs(date);
      final from = max(dayStart, connectedMs);
      final to = min(dayStart + _dayMs - 1, nowMs);
      if (to > from) {
        payloads
            .add(await cloud.samples(token, huaweiCloudDataTypes, from, to));
      }
    }
    if (!_describedSamples) {
      _describedSamples = true;
      stdout.writeln(
        '[huawei-sync] response shape: ${describeHuaweiCloudPayloadShape(payloads)}',
      );
    }
    final days = inWindow(parseHuaweiCloudSamples(payloads));

    final workouts = await _optional('workouts', () async {
      final payload = await cloud.workouts(
        token,
        max(_dayStartMs(startDate), connectedMs),
        endMs,
      );
      if (!_describedWorkouts) {
        _describedWorkouts = true;
        stdout.writeln(
          '[huawei-sync] workouts shape: '
          '${describeHuaweiActivityPayloadShape(<Object?>[payload])}',
        );
      }
      final saved = await energy.activities(
        addCalendarDays(startDate, -1),
        addCalendarDays(endDate, 1),
      );
      final known = saved.map((a) => a['externalId']).toSet();
      final found = parseHuaweiCloudActivities(<Object?>[payload]);
      final fresh = newWorkouts(found, saved).toSet();
      return energy.saveActivities(
        found
            .where((a) => known.contains(a['externalId']) || fresh.contains(a)),
        'huawei_api',
      );
    });

    // Daily totals come in whole days, so they start the day after connecting.
    final firstFullDay =
        startDate == connectedDate ? addCalendarDays(startDate, 1) : startDate;
    var movementDays = 0;
    if (!_before(endDate, firstFullDay)) {
      final totals = <Object?>[
        await _optional<Object?>(
          'daily activity summary',
          () => cloud.dailyTotals(
              token, huaweiDailySummaryType, firstFullDay, endDate),
        ),
        await _optional<Object?>(
          'distance & calories',
          () => cloud.samples(
            token,
            const <String>[huaweiDistanceType, huaweiCaloriesType],
            _dayStartMs(firstFullDay),
            endMs,
          ),
        ),
      ].nonNulls;
      final movement = inWindow(parseHuaweiMovementDays(totals))
          .where((d) => !_before(d.text('logDate'), firstFullDay))
          .toList();
      if (movement.isNotEmpty) {
        movementDays = await energy.saveMovement(movement);
      }
    }

    final (logs, cycle) =
        await (energy.logs(startDate, endDate), energy.cycle()).wait;
    final saved = <String, Json>{
      for (final log in logs) log.text('logDate'): log
    };
    await energy.saveLogs(<Json>[
      for (final day in days)
        <String, Object?>{
          ...watchDay(day, saved[day['logDate']], cycle),
          // The day of the sign-in is only partly readable; keep a fuller count.
          if (day['logDate'] == connectedDate && day['steps'] != null)
            'steps': max(
                day.whole('steps'), saved[connectedDate]?.whole('steps') ?? 0),
          'source': 'huawei_api',
        },
    ]);
    // Counts only, never measurements (SECURITY.md §7).
    stdout.writeln('[huawei-sync] movement days $movementDays');
    return <String, Object?>{
      'synced': true,
      'skipped': false,
      'syncedDates': days.map((d) => d.text('logDate')).toList()..sort(),
      'activitiesSynced': workouts ?? 0,
      'movementDaysSynced': movementDays,
      'fromDate': startDate,
      'logDate': endDate,
      'source': 'huawei_api',
    };
  }

  /// A part that may be missing, such as a permission that was not given.
  Future<T?> _optional<T>(String label, Future<T> Function() run) async {
    try {
      return await run();
    } on HuaweiSignedOut {
      rethrow;
    } on Exception {
      stderr.writeln('[huawei-sync] $label skipped this run');
      return null;
    }
  }
}
