import 'package:shelf/shelf.dart';

import '../config.dart';
import '../http/json.dart';

const Map<String, String> _corsRules = <String, String>{
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers':
      'Content-Type,Authorization,Idempotency-Key,X-Health-Sync-Token',
};

/// The content rules sent in production (ADR-067).
String buildProductionCsp(ServerConfig config) => <String>[
      "default-src 'self'",
      "script-src 'self' https://sdk.scdn.co",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self' data:",
      "frame-src 'self' https://sdk.scdn.co",
      <String>[
        "connect-src 'self'",
        if (config.supabaseUrl.isNotEmpty) config.supabaseUrl,
        'https://*.supabase.co',
        'https://accounts.spotify.com',
        'https://api.spotify.com',
        'https://*.scdn.co',
        'https://*.spotify.com',
        'wss://*.spotify.com',
      ].join(' '),
      "worker-src 'self'",
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ');

Map<String, String> securityHeaders(ServerConfig config) => <String, String>{
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-DNS-Prefetch-Control': 'off',
      'Origin-Agent-Cluster': '?1',
      if (config.isProd) ...<String, String>{
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'Content-Security-Policy': buildProductionCsp(config),
      },
    };

/// Adds the security headers to every response. A header the route set itself
/// wins.
Middleware addSecurityHeaders(ServerConfig config) {
  final headers = securityHeaders(config);
  return (inner) => (request) async {
        final response = await inner(request);
        return response.change(
          headers: <String, String>{
            for (final MapEntry(:key, :value) in headers.entries)
              if (!response.headers.containsKey(key)) key: value,
          },
        );
      };
}

/// Answers cross-origin requests: any origin in development, only the listed
/// ones in production.
Middleware handleCors(ServerConfig config) => (inner) => (request) async {
      final origin = request.headers['origin'];
      if (origin == null || origin.isEmpty) return inner(request);
      if (config.isProd && !config.allowedOrigins.contains(origin)) {
        return const ApiError(
          403,
          'CORS_FORBIDDEN',
          'Request origin is not permitted.',
        ).toResponse();
      }
      final response =
          request.method == 'OPTIONS' ? Response(204) : await inner(request);
      return response.change(
        headers: <String, String>{
          ..._corsRules,
          'Access-Control-Allow-Origin': origin,
          'Vary': 'Origin',
        },
      );
    };
