import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import '../http/json.dart';
import '../security/crypto.dart';

/// Huawei did not take the access token: the person must sign in again.
class HuaweiSignedOut implements Exception {
  const HuaweiSignedOut();
}

/// Huawei has not approved this app's Health Kit access yet.
class HuaweiNotApproved implements Exception {
  const HuaweiNotApproved();
}

/// Huawei could not answer.
class HuaweiFailed implements Exception {
  const HuaweiFailed();
}

const Duration _timeout = Duration(seconds: 20);

/// Huawei Health Kit over the internet. Answers hold health data, so only
/// status codes are logged (SECURITY.md §7).
class HuaweiCloud {
  const HuaweiCloud({required this.config, required this.client});

  final ServerConfig config;
  final http.Client client;

  Future<Json> exchangeCode(String code, DateTime now) => _tokens(
        <String, String>{
          'grant_type': 'authorization_code',
          'code': code,
          'redirect_uri': config.huaweiRedirectUri,
        },
        now,
      );

  Future<Json> refresh(String refreshToken, DateTime now) => _tokens(
        <String, String>{
          'grant_type': 'refresh_token',
          'refresh_token': refreshToken,
        },
        now,
      );

  Future<Json> _tokens(Map<String, String> fields, DateTime now) async {
    final response = await client.post(
      Uri.parse(huaweiOauthTokenUrl),
      body: <String, String>{
        ...fields,
        'client_id': config.huaweiClientId,
        'client_secret': config.huaweiClientSecret,
      },
    ).timeout(_timeout);
    if (response.statusCode ~/ 100 != 2) throw const HuaweiFailed();
    final reply = decodeJson(utf8.decode(response.bodyBytes));
    final accessToken = reply is Json ? reply.filled('access_token') : null;
    if (reply is! Json || accessToken == null) throw const HuaweiFailed();
    final asked = jsNumber(reply['expires_in']);
    final seconds = asked.isNaN || asked == 0 ? 3600 : asked.toInt();
    // A minute early, so a token never runs out during a sync.
    final life = Duration(seconds: seconds - 60 < 60 ? 60 : seconds - 60);
    return <String, Object?>{
      'accessToken': accessToken,
      'refreshToken': reply.filled('refresh_token'),
      'tokenExpiresAt': isoMillis(now.add(life)),
      'scopes': reply
              .filled('scope')
              ?.split(RegExp(r'\s+'))
              .where((s) => s.isNotEmpty)
              .toList() ??
          huaweiMinScopes,
    };
  }

  /// Measurements of [types] between two moments.
  Future<Object?> samples(
          String token, List<String> types, int fromMs, int toMs) =>
      _ask('samples', token, huaweiHealthkitPolymerizeUrl, <String, Object?>{
        'polymerizeWith': <Json>[
          for (final type in types) <String, Object?>{'dataTypeName': type},
        ],
        'startTime': fromMs,
        'endTime': toMs,
      });

  /// Totals of whole days.
  Future<Object?> dailyTotals(
          String token, String type, String from, String to) =>
      _ask('daily totals', token, huaweiDailyPolymerizeUrl, <String, Object?>{
        'dataTypes': <String>[type],
        'startDay': from.replaceAll('-', ''),
        'endDay': to.replaceAll('-', ''),
        'timeZone': '+0800',
      });

  Future<Object?> workouts(String token, int fromMs, int toMs) => _ask(
        'workouts',
        token,
        'https://health-api.cloud.huawei.com/healthkit/v2/activityRecords'
            '?startTime=$fromMs&endTime=$toMs',
      );

  Future<Object?> _ask(String label, String token, String url,
      [Json? body]) async {
    final headers = <String, String>{
      'authorization': 'Bearer $token',
      'content-type': 'application/json;charset=UTF-8',
      'x-client-id': config.huaweiClientId,
      'x-version': '1.0.0',
      'x-caller-trace-id': newUuid(),
    };
    final uri = Uri.parse(url);
    final response = await (body == null
            ? client.get(uri, headers: headers)
            : client.post(uri, headers: headers, body: jsonEncode(body)))
        .timeout(_timeout);
    final status = response.statusCode;
    if (status ~/ 100 == 2) return decodeJson(utf8.decode(response.bodyBytes));
    if (status == 401) throw const HuaweiSignedOut();
    stderr.writeln('[huawei-sync] $label returned HTTP $status');
    throw status == 403 ? const HuaweiNotApproved() : const HuaweiFailed();
  }
}
