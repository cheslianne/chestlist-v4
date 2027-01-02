import 'package:shelf/shelf.dart';
import 'package:shelf_router/shelf_router.dart';

import 'app.dart';
import 'http/api.dart';
import 'http/json.dart';
import 'http/schema.dart';
import 'middleware/rate_limit.dart';
import 'middleware/security_headers.dart';
import 'middleware/static_files.dart';
import 'routes/ai.dart';
import 'routes/bookshelf.dart';
import 'routes/checkins.dart';
import 'routes/companion.dart';
import 'routes/compass.dart';
import 'routes/energy_cycle.dart';
import 'routes/export.dart';
import 'routes/extras.dart';
import 'routes/finances.dart';
import 'routes/habits.dart';
import 'routes/health.dart';
import 'routes/huawei.dart';
import 'routes/intervals.dart';
import 'routes/notes.dart';
import 'routes/planner.dart';
import 'routes/pursuits.dart';
import 'routes/reminders.dart';
import 'routes/spotify.dart';

/// The public server: `/api/*`, and the web app when `STATIC_DIR` is set.
Handler createApiHandler(Services services) {
  final config = services.config;
  final router = Router(
    notFoundHandler: (_) =>
        const ApiError(404, 'NOT_FOUND', 'This address does not exist.')
            .toResponse(),
  );
  addHealthRoutes(services, router);
  ApiRoutes at(
    String path, {
    bool anyContentType = false,
    bool remembersAnswers = true,
  }) =>
      ApiRoutes(services, router, '/api/v1$path',
          anyContentType: anyContentType, remembersAnswers: remembersAnswers);
  addFinanceRoutes(at('/finances'));
  addPlannerRoutes(at('', anyContentType: true));
  addHabitRoutes(at('/habits'));
  addCheckinRoutes(at('/checkins'));
  addCompassRoutes(at(''));
  addCompanionRoutes(at('/companion'));
  addReminderRoutes(at('/reminders'));
  addNotesRoutes(at('/notes', anyContentType: true, remembersAnswers: false));
  addBookshelfRoutes(at('/bookshelf', anyContentType: true));
  addPursuitRoutes(at('', anyContentType: true));
  addExtrasRoutes(at(''));
  addExportRoutes(at('/export'));
  addEnergyCycleRoutes(at('/energy-cycle', anyContentType: true));
  addHuaweiRoutes(at('/integrations/huawei', anyContentType: true));
  addIntervalsRoutes(at('/integrations/intervals'));
  addAiRoutes(<ApiRoutes>[
    at('/ai', anyContentType: true),
    // The address older installs of the app still use.
    ApiRoutes(services, router, '/api', anyContentType: true),
  ]);
  at('/analytics').post(
    '/year-summary',
    (c) {
      const invalid =
          ApiError(400, 'INVALID_PAYLOAD', 'year and days array are required.');
      if (c.body['year'] is! num || c.body['days'] is! List) throw invalid;
      return ok(yearSummaryOf(c.body) ?? (throw invalid));
    },
    body: const AnyObject(),
  );

  final limiter = WindowLimiter(
    limit: config.isProd ? 120 : 600,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Please wait a moment and try again.',
    trustProxy: config.trustProxy,
    now: services.now,
  );
  final read =
      const Pipeline().addMiddleware(readLimitedBody()).addHandler(router.call);
  final spotify = SpotifyBridge(services);
  final web = config.staticDir.isEmpty ? null : serveWebApp(config.staticDir);

  Future<Response> api(Request request) async {
    final path = request.url.path;
    final clean = path.endsWith('/')
        ? Request(
            request.method,
            request.requestedUri.replace(
              path: request.requestedUri.path.replaceAll(RegExp(r'/+$'), ''),
            ),
            headers: request.headers,
            body: request.read(),
            context: request.context,
          )
        : request;
    return services.rateLimits
        ? limiter.guard(clean, () async => read(clean))
        : read(clean);
  }

  return const Pipeline()
      .addMiddleware(addSecurityHeaders(config))
      .addMiddleware(handleCors(config))
      .addHandler((request) async {
    try {
      // Before the rate limit: the app asks for the result every second.
      final bridged = await spotify(request);
      if (bridged != null) return bridged;
      final path = request.url.path;
      if (path == 'api' || path.startsWith('api/')) return await api(request);
      return await web?.call(request) ?? Response.notFound('Not Found');
    } on HijackException {
      rethrow;
    } catch (error) {
      logFailure(error, request);
      return const ApiError(
        500,
        'INTERNAL_ERROR',
        'Something went wrong on our end. Please try again.',
      ).toResponse();
    }
  });
}

/// Joins the public server with the helper routes apps/api calls: `/health`
/// and `/v1/*`.
Handler serverHandler({required Handler api, Handler? internal}) => (request) {
      final path = request.url.path;
      final forInternal = path == 'health' || path.startsWith('v1/');
      return internal != null && forInternal ? internal(request) : api(request);
    };
