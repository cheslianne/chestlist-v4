import 'package:shelf/shelf.dart';
import 'package:shelf_router/shelf_router.dart';

import 'app.dart';
import 'http/api.dart';
import 'http/json.dart';
import 'http/schema.dart';
import 'middleware/rate_limit.dart';
import 'middleware/security_headers.dart';
import 'middleware/static_files.dart';
import 'routes/checkins.dart';
import 'routes/companion.dart';
import 'routes/compass.dart';
import 'routes/energy_cycle.dart';
import 'routes/finances.dart';
import 'routes/habits.dart';
import 'routes/health.dart';
import 'routes/huawei.dart';
import 'routes/intervals.dart';
import 'routes/planner.dart';
import 'routes/reminders.dart';

/// The public server: `/api/*`, and the web app when `STATIC_DIR` is set.
Handler createApiHandler(Services services) {
  final config = services.config;
  final router = Router(
    notFoundHandler: (_) =>
        const ApiError(404, 'NOT_FOUND', 'This address does not exist.')
            .toResponse(),
  );
  addHealthRoutes(services, router);
  ApiRoutes at(String path, {bool anyContentType = false}) =>
      ApiRoutes(services, router, '/api/v1$path',
          anyContentType: anyContentType);
  addFinanceRoutes(at('/finances'));
  addPlannerRoutes(at('', anyContentType: true));
  addHabitRoutes(at('/habits'));
  addCheckinRoutes(at('/checkins'));
  addCompassRoutes(at(''));
  addCompanionRoutes(at('/companion'));
  addReminderRoutes(at('/reminders'));
  addEnergyCycleRoutes(at('/energy-cycle', anyContentType: true));
  addHuaweiRoutes(at('/integrations/huawei', anyContentType: true));
  addIntervalsRoutes(at('/integrations/intervals'));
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
