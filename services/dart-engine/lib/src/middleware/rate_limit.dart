import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:shelf/shelf.dart';

import '../http/json.dart';

InternetAddress? _parseIp(String? raw) {
  var text = raw?.trim() ?? '';
  if (text.startsWith('[') && text.contains(']')) {
    text = text.substring(1, text.indexOf(']'));
  }
  final zone = text.indexOf('%');
  if (zone >= 0) text = text.substring(0, zone);
  final ip = InternetAddress.tryParse(text);
  if (ip == null || ip.type != InternetAddressType.IPv6) return ip;
  // ::ffff:a.b.c.d is an IPv4 address in IPv6 clothing.
  final bytes = ip.rawAddress;
  final mapped = bytes.take(10).every((b) => b == 0) &&
      bytes[10] == 0xff &&
      bytes[11] == 0xff;
  return mapped
      ? InternetAddress.fromRawAddress(Uint8List.sublistView(bytes, 12))
      : ip;
}

/// Whether the other end of the connection is a private, loopback or host
/// proxy address, so its `X-Forwarded-For` can be believed.
bool isTrustedProxyPeer(String? peer) {
  final ip = _parseIp(peer);
  if (ip == null) return false;
  if (ip.isLoopback || ip.isLinkLocal) return true;
  final bytes = ip.rawAddress;
  final (a, b) = (bytes[0], bytes[1]);
  return ip.type == InternetAddressType.IPv4
      ? a == 10 ||
          (a == 172 && b >= 16 && b <= 31) ||
          (a == 192 && b == 168) ||
          (a == 100 && b >= 64 && b <= 127)
      : (a & 0xfe) == 0xfc;
}

/// One bucket per IPv4 address, or per IPv6 /56: one home can use many
/// addresses inside it.
String rateLimitKey(String? raw) {
  final ip = _parseIp(raw);
  if (ip == null) return 'unknown';
  if (ip.type == InternetAddressType.IPv4) return ip.address;
  final prefix = ip.rawAddress
      .take(7)
      .map((b) => b.toRadixString(16).padLeft(2, '0'))
      .join();
  return 'v6:$prefix/56';
}

String clientKey(Request request, {required bool trustProxy}) {
  final info = request.context['shelf.io.connection_info'];
  final peer = info is HttpConnectionInfo ? info.remoteAddress.address : null;
  if (trustProxy && (peer == null || isTrustedProxyPeer(peer))) {
    final hops = (request.headers['x-forwarded-for'] ?? '').split(',');
    for (final hop in hops.reversed) {
      if (_parseIp(hop) != null) return rateLimitKey(hop);
    }
  }
  return peer == null ? '127.0.0.1' : rateLimitKey(peer);
}

class _Bucket {
  _Bucket(this.resetAtMs);

  int count = 0;
  int resetAtMs;
}

/// Counts requests per client in fixed windows.
class WindowLimiter {
  WindowLimiter({
    required this.limit,
    required this.code,
    required this.message,
    required this.trustProxy,
    required this.now,
    this.window = const Duration(minutes: 1),
    this.maxKeys = 10000,
  });

  final int limit;
  final String code;
  final String message;
  final bool trustProxy;
  final DateTime Function() now;
  final Duration window;
  final int maxKeys;

  final Map<String, _Bucket> _buckets = <String, _Bucket>{};

  /// Shared by new clients while every tracked one is still active, so nobody
  /// gets a fresh count early.
  final _Bucket _overflow = _Bucket(0);

  Future<Response> guard(
    Request request,
    Future<Response> Function() next,
  ) async {
    final nowMs = now().millisecondsSinceEpoch;
    final bucket = _bucketFor(
      clientKey(request, trustProxy: trustProxy),
      nowMs,
    );
    if (bucket.resetAtMs <= nowMs) {
      bucket
        ..count = 0
        ..resetAtMs = nowMs + window.inMilliseconds;
    }
    bucket.count += 1;
    final reset = max(1, ((bucket.resetAtMs - nowMs) / 1000).ceil());
    final blocked = bucket.count > limit;
    final response =
        blocked ? ApiError(429, code, message).toResponse() : await next();
    return response.change(
      headers: <String, String>{
        'RateLimit':
            'limit=$limit, remaining=${max(0, limit - bucket.count)}, reset=$reset',
        'RateLimit-Policy': '$limit;w=${window.inSeconds}',
        if (blocked) 'Retry-After': '$reset',
      },
    );
  }

  _Bucket _bucketFor(String key, int nowMs) {
    final known = _buckets[key];
    if (known != null) return known;
    if (_buckets.length >= maxKeys) {
      _buckets.removeWhere((_, bucket) => bucket.resetAtMs <= nowMs);
    }
    return _buckets.length < maxKeys
        ? _buckets[key] = _Bucket(nowMs + window.inMilliseconds)
        : _overflow;
  }
}
