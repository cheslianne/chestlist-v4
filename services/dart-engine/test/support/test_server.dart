import 'dart:convert';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:chestlist_dart_engine/src/api.dart';
import 'package:chestlist_dart_engine/src/config.dart';
import 'package:chestlist_dart_engine/src/http/api.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shelf/shelf.dart';

import 'fake_supabase.dart';

const String _supabase = 'http://supabase.test';

/// Settings for tests. The keys are made up.
Map<String, String> testEnv(
        [Map<String, String> more = const <String, String>{}]) =>
    <String, String>{
      'NODE_ENV': 'test',
      'APP_URL': 'http://localhost:3000',
      'SUPABASE_URL': _supabase,
      'SUPABASE_ANON_KEY': anonKey,
      'SUPABASE_SERVICE_ROLE_KEY': serviceKey,
      'DIARY_ENCRYPTION_KEY': 'ab' * 32,
      'HEALTH_TOKEN_ENCRYPTION_KEY': 'cd' * 32,
      ...more,
    };

/// The real server, with the fake Supabase and prepared outside answers.
class TestServer {
  TestServer(
    this.fake, {
    Map<String, String> env = const <String, String>{},
    this.outside,
    this.clock,
    bool rateLimits = false,
  }) {
    services = Services(
      config: ServerConfig.fromEnvironment(testEnv(env)),
      client: MockClient(_send),
      now: () => clock ?? fake.now,
      rateLimits: rateLimits,
    );
    handler = createApiHandler(services);
  }

  final FakeSupabase fake;

  /// The server's own clock; the database's when not set.
  DateTime? clock;

  /// Answers calls to anything but Supabase.
  final http.Response Function(http.Request request)? outside;
  final List<http.Request> outsideCalls = <http.Request>[];
  late final Services services;
  late final Handler handler;

  Future<http.Response> _send(http.Request request) async {
    if (!request.url.toString().startsWith(_supabase)) {
      outsideCalls.add(request);
      return outside?.call(request) ??
          (throw http.ClientException(
              'No answer prepared for ${request.url.host}'));
    }
    final response = await fake.handle(
      Request(
        request.method,
        request.url,
        headers: request.headers,
        body: request.bodyBytes,
      ),
    );
    return http.Response.bytes(
      utf8.encode(await response.readAsString()),
      response.statusCode,
      headers: response.headers,
    );
  }

  Future<Response> send(
    String method,
    String path, {
    Object? body,
    String? as = 'jwt-ana',
    Map<String, String> headers = const <String, String>{},
  }) async =>
      handler(
        Request(
          method,
          Uri.parse('http://localhost:4001$path'),
          headers: <String, String>{
            if (as != null) 'authorization': 'Bearer $as',
            if (body != null) 'content-type': 'application/json',
            ...headers,
          },
          body: body == null || body is String ? body : jsonEncode(body),
        ),
      );
}

extension ReadAnswer on Response {
  Future<Json> json() async => jsonDecode(await readAsString()) as Json;
}
