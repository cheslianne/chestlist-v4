import 'dart:convert';
import 'package:shelf/shelf.dart';

const Map<String, String> _jsonHeaders = <String, String>{
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

Response okJson(Object? data, {int status = 200}) {
  return Response(
    status,
    body: jsonEncode(<String, Object?>{'data': data, 'error': null}),
    headers: _jsonHeaders,
  );
}

Response errorJson(
  int status,
  String code,
  String message, {
  Map<String, Object?>? details,
}) {
  return Response(
    status,
    body: jsonEncode(<String, Object?>{
      'data': null,
      'error': <String, Object?>{
        'code': code,
        'message': message,
        if (details != null) 'details': details,
      },
    }),
    headers: _jsonHeaders,
  );
}

/// Constant-time string equality to prevent timing leaks on internal token checks.
bool constantTimeEquals(String a, String b) {
  final aBytes = utf8.encode(a);
  final bBytes = utf8.encode(b);
  var diff = aBytes.length ^ bBytes.length;
  final maxLen = aBytes.length > bBytes.length ? aBytes.length : bBytes.length;
  for (var i = 0; i < maxLen; i++) {
    final x = i < aBytes.length ? aBytes[i] : 0;
    final y = i < bBytes.length ? bBytes[i] : 0;
    diff |= x ^ y;
  }
  return diff == 0;
}

/// Enforces X-Internal-Token on all /v1/* routes; /health remains accessible on loopback.
Middleware requireInternalSecret(String expectedSecret) {
  return (Handler innerHandler) {
    return (Request request) async {
      if (request.url.path == 'health') {
        return innerHandler(request);
      }
      final provided = request.headers['x-internal-token'] ?? '';
      if (expectedSecret.isEmpty ||
          provided.isEmpty ||
          !constantTimeEquals(provided, expectedSecret)) {
        return errorJson(
          401,
          'INTERNAL_UNAUTHORIZED',
          'Missing or invalid internal engine token.',
        );
      }
      return innerHandler(request);
    };
  };
}
