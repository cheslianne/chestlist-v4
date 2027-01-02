import 'dart:convert';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

import '../http/json.dart';

/// A refused or failed database call. Only [code] is safe to log.
class DbError implements Exception {
  const DbError(this.status, {this.code = '', this.message = ''});

  final int status;
  final String code;
  final String message;

  /// A unique rule refused the row.
  bool get isDuplicate => code == '23505';

  @override
  String toString() => 'DbError($status, $code)';
}

/// A PostgREST filter other than "equals".
class Op {
  const Op(this.value);

  final String value;
}

const Op isNull = Op('is.null');
const Op notNull = Op('not.is.null');
Op atLeast(Object value) => Op('gte.$value');
Op atMost(Object value) => Op('lte.$value');
Op above(Object value) => Op('gt.$value');
Op below(Object value) => Op('lt.$value');
List<Op> between(Object from, Object to) => <Op>[atLeast(from), atMost(to)];
Op oneOf(Iterable<Object> values) => Op(
    'in.(${values.map((v) => '"${'$v'.replaceAll(r'\', r'\\').replaceAll('"', r'\"')}"').join(',')})');

/// Rows that match every entry: a plain value means "equals".
typedef Where = Map<String, Object>;

/// Supabase over HTTP for one caller.
///
/// [token] goes out as the bearer token. With the signed-in user's own JWT,
/// PostgreSQL row level security decides what it may touch; the server's
/// service key is only for tables no user may reach (docs/SECURITY.md).
class Db {
  Db({
    required this.baseUrl,
    required this.apiKey,
    required this.token,
    required this.client,
  });

  final String baseUrl;
  final String apiKey;
  final String token;
  final http.Client client;

  static const Duration _timeout = Duration(seconds: 15);

  Future<List<Json>> select(
    String table,
    Where where, {
    String columns = '*',
    String? order,
    int? limit,
    int? offset,
  }) async =>
      _rows(
        await _send('GET', '/rest/v1/$table', query: <String, Object>{
          'select': columns,
          ..._filters(where),
          if (order != null) 'order': order,
          if (limit != null) 'limit': '$limit',
          if (offset != null) 'offset': '$offset',
        }),
      );

  Future<Json?> find(String table, Where where, {String columns = '*'}) async =>
      (await select(table, where, columns: columns, limit: 1)).firstOrNull;

  /// Every matching row, however many there are. [order] must be unique, so no
  /// row is skipped or repeated between pages.
  Future<List<Json>> selectAll(
    String table,
    Where where, {
    String columns = '*',
    required String order,
    int pageSize = 1000,
  }) async {
    final rows = <Json>[];
    while (true) {
      final page = await select(
        table,
        where,
        columns: columns,
        order: order,
        limit: pageSize,
        offset: rows.length,
      );
      rows.addAll(page);
      if (page.length < pageSize) return rows;
    }
  }

  Future<int> count(String table, Where where) async {
    final response = await _send(
      'HEAD',
      '/rest/v1/$table',
      query: <String, Object>{'select': 'id', ..._filters(where)},
      prefer: 'count=exact',
    );
    return int.tryParse(
          response.headers['content-range']?.split('/').last ?? '',
        ) ??
        0;
  }

  Future<Json> insert(String table, Json row) async =>
      (await insertAll(table, <Json>[row])).first;

  Future<List<Json>> insertAll(String table, List<Json> rows) async => _rows(
        await _send(
          'POST',
          '/rest/v1/$table',
          query: const <String, Object>{'select': '*'},
          body: rows,
          prefer: 'return=representation',
        ),
      );

  Future<List<Json>> upsertAll(
    String table,
    List<Json> rows, {
    required String onConflict,
    bool keepExisting = false,
  }) async =>
      _rows(
        await _send(
          'POST',
          '/rest/v1/$table',
          query: <String, Object>{'select': '*', 'on_conflict': onConflict},
          body: rows,
          prefer:
              'resolution=${keepExisting ? 'ignore' : 'merge'}-duplicates,return=representation',
        ),
      );

  Future<Json> upsert(String table, Json row,
          {required String onConflict}) async =>
      (await upsertAll(table, <Json>[row], onConflict: onConflict)).first;

  /// The changed rows; none when nothing matched.
  Future<List<Json>> update(String table, Where where, Json values) async =>
      _rows(
        await _send(
          'PATCH',
          '/rest/v1/$table',
          query: <String, Object>{'select': '*', ..._filters(where)},
          body: values,
          prefer: 'return=representation',
        ),
      );

  /// How many rows were removed.
  Future<int> delete(String table, Where where) async => _rows(
        await _send(
          'DELETE',
          '/rest/v1/$table',
          query: <String, Object>{'select': '*', ..._filters(where)},
          prefer: 'return=representation',
        ),
      ).length;

  Future<Object?> rpc(String name, Json args) async =>
      _decode(await _send('POST', '/rest/v1/rpc/$name', body: args));

  /// Supabase Storage.
  Future<Object?> storage(String method, String path, {Object? body}) async =>
      _decode(await _send(method, '/storage/v1/$path', body: body));

  Map<String, Object> _filters(Where where) => <String, Object>{
        for (final MapEntry(:key, :value) in where.entries)
          key: switch (value) {
            Op() => value.value,
            List<Op>() => <String>[for (final op in value) op.value],
            _ => 'eq.$value',
          },
      };

  Future<http.Response> _send(
    String method,
    String path, {
    Map<String, Object> query = const <String, Object>{},
    Object? body,
    String? prefer,
  }) async {
    final target = Uri.parse('$baseUrl$path');
    final request = http.Request(
      method,
      query.isEmpty ? target : target.replace(queryParameters: query),
    )..headers.addAll(<String, String>{
        'apikey': apiKey,
        'authorization': 'Bearer $token',
        if (prefer != null) 'prefer': prefer,
        if (body != null) 'content-type': 'application/json',
      });
    if (body != null) request.bodyBytes = utf8.encode(encodeJson(body));
    final response = await http.Response.fromStream(
            await client.send(request).timeout(_timeout))
        .timeout(_timeout);
    if (response.statusCode < 400) return response;
    Object? detail;
    try {
      detail = _decode(response);
    } on FormatException {
      // A proxy's HTML page, for example.
    }
    throw DbError(
      response.statusCode,
      code: detail is Map ? '${detail['code'] ?? detail['error'] ?? ''}' : '',
      message: detail is Map ? '${detail['message'] ?? ''}' : '',
    );
  }

  static Object? _decode(http.Response response) => response.bodyBytes.isEmpty
      ? null
      : decodeJson(utf8.decode(response.bodyBytes));

  static List<Json> _rows(http.Response response) =>
      jsonRows(_decode(response));
}
