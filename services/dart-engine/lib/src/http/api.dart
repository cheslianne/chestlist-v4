import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf.dart';
import 'package:shelf_router/shelf_router.dart';

import '../config.dart';
import '../data/supabase.dart';
import '../middleware/idempotency.dart';
import '../middleware/rate_limit.dart';
import '../services/auth_service.dart';
import 'json.dart';
import 'schema.dart';

/// AI requests one account may make in a day (ADR-059).
const int aiDailyLimit = 100;

final RegExp _jsonType = RegExp(
  r'^application/([\w.-]+\+)?json(?:\s*;|$)',
  caseSensitive: false,
);

/// What every route shares.
class Services {
  Services({
    required this.config,
    required this.client,
    TokenVerifier? verifyToken,
    DateTime Function()? now,
    this.rateLimits = true,
  })  : verifyToken = verifyToken ?? supabaseTokenVerifier(config, client),
        now = now ?? DateTime.now;

  final ServerConfig config;
  final http.Client client;
  final TokenVerifier verifyToken;
  final DateTime Function() now;
  final bool rateLimits;

  late final WindowLimiter aiLimiter = WindowLimiter(
    limit: 20,
    code: 'AI_RATE_LIMITED',
    message: 'AI helper is taking a quick breather. Try again in a minute.',
    trustProxy: config.trustProxy,
    now: now,
  );

  late final IdempotencyCache idempotency = IdempotencyCache(now);

  /// The database as the signed-in user: row level security applies.
  Db dbFor(String token) => _db(config.publicKey, token);

  /// The database as the server. Only for tables no user may reach, and for
  /// callers without a session; always filter by user.
  late final Db serverDb =
      _db(config.supabaseServiceRoleKey, config.supabaseServiceRoleKey);

  Db _db(String apiKey, String token) => Db(
        baseUrl: config.supabaseUrl,
        apiKey: apiKey,
        token: token,
        client: client,
      );
}

/// One request being answered.
class Call {
  Call(this.services, this.request, this.params);

  final Services services;
  final Request request;
  final Map<String, String> params;

  String userId = '';
  String email = '';
  String token = '';

  /// The checked body.
  Json body = <String, Object?>{};

  late final Db db = services.dbFor(token);
  Db get serverDb => services.serverDb;
  ServerConfig get config => services.config;

  late final DateTime now = services.now();
  String get nowIso => isoMillis(now);
  String get today => manilaDateOf(now);

  String param(String name) => Uri.decodeComponent(params[name] ?? '');
  String? query(String name) => request.url.queryParameters[name];
}

typedef Action = FutureOr<Response> Function(Call call);

/// What to say when a body is refused. Without a message the first rule that
/// failed is quoted.
typedef Refusal = ({String code, String? message});

/// Registers routes that share one error style.
class ApiRoutes {
  ApiRoutes(
    this.services,
    this.router,
    this.prefix, {
    this.anyContentType = false,
    this.remembersAnswers = true,
  });

  final Services services;
  final Router router;
  final String prefix;

  /// Reads bodies as JSON whatever their content type says, for the automation
  /// apps that do not send one.
  final bool anyContentType;

  /// Whether a repeated `Idempotency-Key` gets the first answer again. Off for
  /// the diary, whose answers must never wait in memory.
  final bool remembersAnswers;

  void get(
    String path,
    Action action, {
    ApiError? fail,
    bool open = false,
    WindowLimiter? limiter,
  }) =>
      _add('GET', path, action, fail: fail, open: open, limiter: limiter);

  void delete(String path, Action action, {ApiError? fail}) =>
      _add('DELETE', path, action, fail: fail);

  void post(
    String path,
    Action action, {
    void Function(Call call)? before,
    Rule? body,
    Refusal? invalid,
    ApiError? fail,
    bool open = false,
    bool ai = false,
    WindowLimiter? limiter,
  }) =>
      _add('POST', path, action,
          limiter: limiter,
          before: before,
          body: body,
          invalid: invalid,
          fail: fail,
          open: open,
          ai: ai);

  /// [before] checks the address and headers ahead of the body.
  void put(
    String path,
    Action action, {
    void Function(Call call)? before,
    Rule? body,
    Refusal? invalid,
    ApiError? fail,
  }) =>
      _add('PUT', path, action,
          before: before, body: body, invalid: invalid, fail: fail);

  void patch(
    String path,
    Action action, {
    Rule? body,
    Refusal? invalid,
    ApiError? fail,
  }) =>
      _add('PATCH', path, action, body: body, invalid: invalid, fail: fail);

  /// [open] routes check the caller themselves. [fail] is the answer when
  /// something unexpected breaks.
  void _add(
    String method,
    String path,
    Action action, {
    void Function(Call call)? before,
    Rule? body,
    Refusal? invalid,
    ApiError? fail,
    bool open = false,
    bool ai = false,
    WindowLimiter? limiter,
  }) {
    router.add(method, '$prefix$path', (Request request) async {
      final call = Call(services, request, request.params);
      try {
        if (!open) await _signIn(call);
        Future<Response> answer() async {
          try {
            before?.call(call);
            if (body != null) {
              call.body = _check(body,
                  await _readBody(request, anyType: anyContentType), invalid);
            }
            return await action(call);
          } on ApiError {
            rethrow;
          } catch (error) {
            if (fail == null) rethrow;
            logFailure(error, request);
            throw fail;
          }
        }

        if (ai) return await _countAi(call, answer);
        if (limiter != null && services.rateLimits) {
          return await limiter.guard(request, () async {
            try {
              return await answer();
            } on ApiError catch (error) {
              return error.toResponse();
            }
          });
        }
        final key = request.headers['idempotency-key']?.trim() ?? '';
        if (method != 'POST' || open || key.isEmpty || !remembersAnswers) {
          return await answer();
        }
        return await services.idempotency.run(
          key: takeChars(key, 200),
          userId: call.userId,
          request: request,
          body: request.context[bodyKey] as List<int>? ?? const <int>[],
          action: () async {
            try {
              return await answer();
            } on ApiError catch (error) {
              return error.toResponse();
            }
          },
        );
      } on ApiError catch (error) {
        return error.toResponse();
      }
    });
  }

  Future<void> _signIn(Call call) async {
    final header = call.request.headers['authorization'] ?? '';
    final token = header.startsWith('Bearer ')
        ? header.substring('Bearer '.length).trim()
        : '';
    if (token.isEmpty) {
      throw const ApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
    }
    final AuthUser? user;
    try {
      user = await services.verifyToken(token);
    } on Exception {
      throw const ApiError(
        401,
        'INVALID_SESSION',
        'Could not verify your session. Please sign in again.',
      );
    }
    if (user == null) {
      throw const ApiError(
        401,
        'INVALID_SESSION',
        'Your session expired. Please sign in again.',
      );
    }
    call
      ..userId = user.id
      ..email = user.email
      ..token = token;
  }

  /// The per-minute limit, then the account's daily limit.
  Future<Response> _countAi(Call call, Future<Response> Function() answer) {
    Future<Response> counted() async {
      if (!await _hasAiLeft(call)) {
        const message =
            "You've used today's AI helps. They come back at midnight.";
        return jsonResponse(
          const <String, Object?>{
            'data': null,
            'error': <String, Object?>{
              'code': 'AI_DAILY_LIMIT',
              'message': message
            },
            'message': message,
          },
          status: 429,
        );
      }
      try {
        return await answer();
      } on ApiError catch (error) {
        return error.toResponse();
      }
    }

    return services.rateLimits
        ? services.aiLimiter.guard(call.request, counted)
        : counted();
  }

  /// A counter that cannot be reached allows the request; the per-minute limit
  /// still applies.
  Future<bool> _hasAiLeft(Call call) async {
    // An automation app has no account to count against.
    if (call.userId.isEmpty) return true;
    try {
      final used = await call.serverDb.rpc('consume_usage', <String, Object?>{
        'p_user_id': call.userId,
        'p_day': call.today,
        'p_kind': 'ai',
        'p_limit': aiDailyLimit,
      });
      return jsNumber(used) >= 0;
    } on Exception {
      return true;
    }
  }
}

/// Where the body reader leaves the bytes it has read.
const String bodyKey = 'chestlist.body';

Future<Object?> _readBody(Request request, {required bool anyType}) async {
  if (!anyType && !_jsonType.hasMatch(request.headers['content-type'] ?? '')) {
    return <String, Object?>{};
  }
  final bytes = request.context[bodyKey] as List<int>? ?? const <int>[];
  if (bytes.isEmpty) return <String, Object?>{};
  try {
    return decodeJson(utf8.decode(bytes));
  } on FormatException {
    throw ApiError(
      400,
      'INVALID_JSON',
      'Malformed JSON in request body${anyType ? '.' : ''}',
    );
  }
}

Json _check(Rule rule, Object? value, Refusal? invalid) {
  final issues = <Issue>[];
  final clean = rule.read(value, const <String>[], issues);
  if (issues.isEmpty) return clean! as Json;
  throw invalid == null
      ? validationError(issues)
      : ApiError(400, invalid.code, invalid.message ?? issues.first.message);
}

ApiError validationError(List<Issue> issues) => ApiError(
      400,
      'VALIDATION_ERROR',
      issues.first.message,
      extra: <String, Object?>{
        'issues': <Json>[for (final issue in issues) issue.toJson()],
      },
    );

/// The kind of failure and where, never what was in the request.
void logFailure(Object error, Request request) {
  if (error is ParallelWaitError<Object?, Object?>) {
    stderr.writeln('[Chestlist][ServerError] ${request.method} several reads');
    return;
  }
  final detail = error is DbError ? ' ${error.status} ${error.code}' : '';
  stderr.writeln(
    '[Chestlist][ServerError] ${request.method} ${error.runtimeType}$detail',
  );
}

const Set<String> _fiveMb = <String>{
  'api/v1/energy-cycle/import-huawei-screenshot',
  'api/v1/energy-cycle/import-huawei-json',
};
const Set<String> _onePointFiveMb = <String>{
  'api/v1/bookshelf/photos',
  'api/v1/planner/import-ics',
};

int bodyLimitFor(String path) {
  final clean = path.replaceAll(RegExp(r'/+$'), '');
  if (_fiveMb.contains(clean)) return 5 * 1024 * 1024;
  if (_onePointFiveMb.contains(clean)) return 3 * 512 * 1024;
  return 64 * 1024;
}

/// Reads the body once, up to the limit of its route.
Middleware readLimitedBody() => (inner) => (request) async {
      const tooLarge = ApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        'Request payload is too large.',
      );
      final limit = bodyLimitFor(request.url.path);
      if ((request.contentLength ?? 0) > limit) return tooLarge.toResponse();
      final bytes = BytesBuilder(copy: false);
      await for (final chunk in request.read()) {
        bytes.add(chunk);
        if (bytes.length > limit) return tooLarge.toResponse();
      }
      return inner(
        request.change(context: <String, Object>{bodyKey: bytes.takeBytes()}),
      );
    };
