import 'dart:convert';
import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf.dart';
import 'package:shelf_router/shelf_router.dart';

import 'middleware/internal_auth.dart';
import 'services/book_catalog_service.dart';
import 'services/calendar_sync_service.dart';
import 'services/intervals_service.dart';
import 'services/music_catalog_service.dart';

Handler createDartEngineHandler({
  required String internalSecret,
  required http.Client httpClient,
  String? hardcoverApiToken,
  Duration openLibraryMinGap = const Duration(milliseconds: 1100),
}) {
  final books = BookCatalogService(
    client: httpClient,
    hardcoverApiToken: hardcoverApiToken,
    openLibraryMinGap: openLibraryMinGap,
  );
  final music = MusicCatalogService(client: httpClient);
  final intervals = IntervalsSyncService(client: httpClient);
  final calendar = CalendarSyncService(client: httpClient);

  final router = Router()
    // Loopback health probe consumed by Hono /api/health/ready & Docker entrypoint
    ..get('/health', (Request request) {
      return okJson(<String, Object?>{
        'ok': true,
        'runtime': 'dart-aot',
        'service': 'chestlist-dart-engine',
        'version': '4.0.0',
        'hardcoverConfigured':
            hardcoverApiToken != null && hardcoverApiToken.trim().isNotEmpty,
      });
    })
    // Library: Parallel Open Library + Hardcover Filipino-first book search
    ..get('/v1/library/search', (Request request) async {
      final query = request.url.queryParameters['q'] ?? '';
      final limit =
          int.tryParse(request.url.queryParameters['limit'] ?? '10') ?? 10;
      try {
        final results = await books.search(query, limit: limit.clamp(1, 20));
        return okJson(<String, Object?>{
          'results': results.map((b) => b.toJson()).toList(),
        });
      } on FormatException catch (e) {
        return errorJson(400, 'INVALID_QUERY', e.message);
      } on StateError catch (e) {
        return errorJson(503, e.message, 'Book search catalogues unavailable.');
      }
    })
    ..get('/v1/library/description', (Request request) async {
      final workKey = request.url.queryParameters['workKey'];
      final hcId = int.tryParse(request.url.queryParameters['hardcoverId'] ?? '');
      if (workKey != null && workKey.isNotEmpty && !isValidOpenLibraryWorkKey(workKey)) {
        return errorJson(400, 'INVALID_WORK_KEY', 'Invalid Open Library work key.');
      }
      try {
        final desc = await books.fetchDescription(
          workKey: workKey,
          hardcoverId: hcId,
        );
        return okJson(desc.toJson());
      } catch (_) {
        return errorJson(503, 'BOOK_SEARCH_UNAVAILABLE', 'Description unavailable.');
      }
    })
    // Music: Parallel Deezer + iTunes PH search, Apple Music PH trending & LRCLIB chorus
    ..get('/v1/music/search', (Request request) async {
      final query = request.url.queryParameters['q'] ?? '';
      if (query.trim().isEmpty) {
        return errorJson(400, 'INVALID_QUERY', 'Missing song query.');
      }
      final limit =
          int.tryParse(request.url.queryParameters['limit'] ?? '8') ?? 8;
      final tracks = await music.search(query, limit: limit.clamp(1, 15));
      return okJson(<String, Object?>{
        'tracks': tracks.map((t) => t.toJson()).toList(),
      });
    })
    ..get('/v1/music/trending', (Request request) async {
      final limit =
          int.tryParse(request.url.queryParameters['limit'] ?? '15') ?? 15;
      final tracks = await music.trendingPhilippines(limit: limit.clamp(1, 25));
      return okJson(<String, Object?>{
        'region': 'PH',
        'tracks': tracks.map((t) => t.toJson()).toList(),
      });
    })
    ..get('/v1/music/lyrics', (Request request) async {
      final title = (request.url.queryParameters['title'] ?? '').trim();
      final artist = (request.url.queryParameters['artist'] ?? '').trim();
      if (title.isEmpty || artist.isEmpty) {
        return errorJson(400, 'INVALID_PARAMS', 'title and artist are required.');
      }
      final payload = await music.fetchSyncedLyrics(title: title, artist: artist);
      return okJson(payload);
    })
    // Watch telemetry sync via Intervals.icu (ADR-069)
    ..post('/v1/integrations/intervals/sync', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final apiKey = (body['apiKey'] as String?)?.trim() ?? '';
      final oldest = (body['oldestDate'] as String?)?.trim() ?? '';
      final newest = (body['newestDate'] as String?)?.trim() ?? '';
      if (apiKey.isEmpty || oldest.length != 10 || newest.length != 10) {
        return errorJson(
          400,
          'INVALID_PARAMS',
          'apiKey, oldestDate, and newestDate (YYYY-MM-DD) are required.',
        );
      }

      final existingRaw =
          (body['existingDays'] as List<dynamic>?) ?? const <dynamic>[];
      final existingByDate = <String, WatchDayRecord>{};
      for (final item in existingRaw.whereType<Map<String, dynamic>>()) {
        final rec = WatchDayRecord.fromJson(item);
        existingByDate[rec.date] = rec;
      }

      final existingWorkouts = ((body['existingWorkoutStarts'] as List<dynamic>?) ??
              const <dynamic>[])
          .map((e) => DateTime.tryParse(e.toString())?.toUtc())
          .whereType<DateTime>()
          .toList();

      try {
        final result = await intervals.syncWindow(
          apiKey: apiKey,
          oldestDate: oldest,
          newestDate: newest,
          existingByDate: existingByDate,
          existingWorkoutTimesUtc: existingWorkouts,
        );
        return okJson(result);
      } on StateError catch (e) {
        final status = e.message == 'INTERVALS_KEY_REFUSED' ? 401 : 502;
        return errorJson(status, e.message, 'Intervals.icu sync failed.');
      }
    })
    // Parallel Google Calendar fetcher (ADR-029)
    ..post('/v1/integrations/calendar/fetch', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final accessToken = (body['accessToken'] as String?)?.trim() ?? '';
      final timeMin = (body['timeMin'] as String?)?.trim() ?? '';
      final timeMax = (body['timeMax'] as String?)?.trim() ?? '';
      if (accessToken.isEmpty || timeMin.isEmpty || timeMax.isEmpty) {
        return errorJson(
          400,
          'INVALID_PARAMS',
          'accessToken, timeMin, and timeMax are required.',
        );
      }
      try {
        final result = await calendar.fetchSelectedCalendars(
          accessToken: accessToken,
          timeMinIso: timeMin,
          timeMaxIso: timeMax,
        );
        return okJson(result);
      } on StateError catch (e) {
        final status = e.message == 'GOOGLE_CALENDAR_UNAUTHORIZED' ? 401 : 502;
        return errorJson(status, e.message, 'Google Calendar sync failed.');
      }
    })
    // Analytics: Year-in-Numbers & 2027 Chestlist Wrapped summary (ADR-054, ADR-063)
    ..post('/v1/analytics/year-summary', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final summary = yearSummaryOf(body);
      return summary == null
          ? errorJson(400, 'INVALID_YEAR', 'Valid year is required.')
          : okJson(summary);
    })
    // Finance: Weekly allowance pacing & category cap alerts (integer centavos)
    ..post('/v1/finance/pacing', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final caps = ((body['categoryCaps'] as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(CategoryCapInput.fromJson)
          .toList();
      final report = evaluateWeeklyBudgetPacing(
        allowanceCentavos: (body['allowanceCentavos'] as num?)?.toInt() ?? 0,
        spentCentavos: (body['spentCentavos'] as num?)?.toInt() ?? 0,
        daysLeft: (body['daysLeft'] as num?)?.toInt() ?? 7,
        categoryCaps: caps,
      );
      return okJson(report.toJson());
    })
    // Finance: Snowball vs. Avalanche debt payoff comparison + Alkansya projection
    ..post('/v1/finance/debt-plan', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final debts = ((body['debts'] as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(DebtAccountInput.fromJson)
          .toList();
      final monthlyBudget = (body['monthlyBudgetCentavos'] as num?)?.toInt() ?? 0;
      if (monthlyBudget <= 0 && debts.isNotEmpty) {
        return errorJson(
          400,
          'INVALID_BUDGET',
          'monthlyBudgetCentavos must be positive when debts are provided.',
        );
      }
      final plan = compareDebtPayoffStrategies(
        debts: debts,
        monthlyBudgetCentavos: monthlyBudget,
      );
      return okJson(plan.toJson());
    })
    // Finance: Instant Filipino-context expense categorizer
    ..post('/v1/finance/categorize', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final description = (body['description'] as String?) ?? '';
      return okJson(classifyExpenseFilipino(description).toJson());
    })
    // Wellness: Energy & Cycle phase rhythm + gentle focus-block capacity
    ..post('/v1/wellness/rhythm', (Request request) async {
      final body = await _readJsonBody(request);
      if (body == null) {
        return errorJson(400, 'INVALID_JSON', 'Request body must be valid JSON.');
      }
      final report = evaluateEnergyCycleRhythm(
        daysSinceLastPeriodStart:
            (body['daysSinceLastPeriodStart'] as num?)?.toInt() ?? 0,
        energyLevel: (body['energyLevel'] as num?)?.toInt() ?? 3,
        averageCycleLength: (body['averageCycleLength'] as num?)?.toInt() ?? 28,
        sleepHours: (body['sleepHours'] as num?)?.toDouble(),
      );
      return okJson(report.toJson());
    });

  return const Pipeline()
      .addMiddleware(requireInternalSecret(internalSecret))
      .addHandler(router.call);
}

/// Year in Numbers for the sent days. Null when the year is not valid.
Map<String, Object?>? yearSummaryOf(Map<String, dynamic> body) {
  final year = (body['year'] as num?)?.toInt();
  if (year == null || year < 2020 || year > 2100) return null;
  final days = ((body['days'] as List<dynamic>?) ?? const <dynamic>[])
      .whereType<Map<String, dynamic>>()
      .map(DailyStatInput.fromJson)
      .toList();
  final goals = ((body['monthlyGoals'] as List<dynamic>?) ?? const <dynamic>[])
      .whereType<Map<String, dynamic>>()
      .map(MonthlyGoalInput.fromJson)
      .toList();
  return computeYearSummary(
    year: year,
    days: days,
    monthlyGoals: goals,
    totalSpentCentavos: (body['totalSpentCentavos'] as num?)?.toInt() ?? 0,
    totalSavedCentavos: (body['totalSavedCentavos'] as num?)?.toInt() ?? 0,
  ).toJson();
}

Future<Map<String, dynamic>?> _readJsonBody(Request request) async {
  try {
    final text = await request.readAsString();
    if (text.trim().isEmpty) return null;
    final parsed = jsonDecode(text);
    return parsed is Map<String, dynamic> ? parsed : null;
  } catch (_) {
    return null;
  }
}
