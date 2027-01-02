import 'dart:convert';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:shelf/shelf.dart';

/// Writes numbers as JavaScript does: `5.0` becomes `5`, and a value JSON
/// cannot hold becomes null.
String encodeJson(Object? value) => jsonEncode(_plain(value));

Object? _plain(Object? value) => switch (value) {
      double() when !value.isFinite => null,
      double() when value == value.truncateToDouble() && value.abs() < 1e15 =>
        value.toInt(),
      Map() => <String, Object?>{
          for (final entry in value.entries)
            '${entry.key}': _plain(entry.value),
        },
      Iterable() => <Object?>[for (final item in value) _plain(item)],
      _ => value,
    };

/// Reads JSON with whole numbers as `int`, however they were written.
Object? decodeJson(String text) => jsonDecode(
      text,
      reviver: (_, value) => value is double &&
              value.isFinite &&
              value == value.truncateToDouble() &&
              value.abs() < 1e15
          ? value.toInt()
          : value,
    );

/// An error the client sees: the same `{data, error}` envelope as apps/api.
class ApiError implements Exception {
  const ApiError(this.status, this.code, this.message, {this.extra});

  final int status;
  final String code;
  final String message;

  /// More fields inside `error`, such as `issues`.
  final Json? extra;

  Response toResponse() => jsonResponse(
        <String, Object?>{
          'data': null,
          'error': <String, Object?>{
            'code': code,
            'message': message,
            ...?extra
          },
        },
        status: status,
      );

  @override
  String toString() => 'ApiError($status, $code)';
}

/// The older `{error, message}` shape that the AI and Spotify routes answer
/// with.
class PlainError extends ApiError {
  const PlainError(super.status, super.code, super.message);

  @override
  Response toResponse() => jsonResponse(
        <String, Object?>{'error': code, 'message': message},
        status: status,
      );
}

Response jsonResponse(Object? body, {int status = 200}) => Response(
      status,
      body: encodeJson(body),
      headers: const <String, String>{
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    );

Response ok(Object? data, {int status = 200}) =>
    jsonResponse(<String, Object?>{'data': data, 'error': null},
        status: status);
