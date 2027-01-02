import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:shelf/shelf.dart';

const String anonKey = 'test-anon-key';

/// Everyone's account password.
const String testPassword = 'correct horse';
const String serviceKey = 'test-service-key';

/// The people tests sign in as, by bearer token.
const Map<String, ({String id, String email})> testUsers =
    <String, ({String id, String email})>{
  'jwt-ana': (
    id: 'aaaaaaaa-0000-4000-8000-000000000001',
    email: 'ana@example.test'
  ),
  'jwt-ben': (
    id: 'bbbbbbbb-0000-4000-8000-000000000002',
    email: 'ben@example.test'
  ),
};

class _Column {
  _Column(this.type, this.defaultSql, {required this.required});

  final String type;
  final String? defaultSql;
  bool required;
}

class _Link {
  _Link(this.column, this.parent, {required this.cascade});

  final String column;
  final String parent;
  final bool cascade;
}

class _Table {
  final Map<String, _Column> columns = <String, _Column>{};
  final List<List<String>> unique = <List<String>>[];
  final List<_Link> links = <_Link>[];

  /// What the signed-in owner may do: select, insert, update, delete.
  final Set<String> ownerMay = <String>{};
  bool revoked = false;
  bool sharedRows = false;
  List<Json> rows = <Json>[];
}

class _Refused implements Exception {
  _Refused(this.status, this.code, this.message);

  final int status;
  final String code;
  final String message;
}

/// One call the server made, for tests that look at what was sent.
typedef SeenRequest = ({
  String method,
  String path,
  String bearer,
  String apiKey
});

/// Supabase in memory: Auth, PostgREST, the RPCs and Storage.
///
/// Tables, defaults, unique rules, grants and row level security are read from
/// `supabase/`, so a misspelled column or a missing policy fails here as it
/// would in the real database.
class FakeSupabase {
  FakeSupabase(String repoRoot) {
    final folder = Directory('$repoRoot/supabase/migrations');
    final files =
        folder.listSync().whereType<File>().map((f) => f.path).toList()..sort();
    for (final path in <String>['$repoRoot/supabase/schema.sql', ...files]) {
      _readSql(File(path).readAsStringSync());
    }
  }

  final Map<String, _Table> _tables = <String, _Table>{};
  final List<SeenRequest> seen = <SeenRequest>[];
  final Set<String> uploads = <String>{};

  /// A table that answers with an error, to test failures.
  String? brokenTable;
  DateTime now = DateTime.utc(2026, 7, 15, 4);
  int _nextId = 0;

  void reset() {
    for (final table in _tables.values) {
      table.rows = <Json>[];
    }
    seen.clear();
    uploads.clear();
    brokenTable = null;
    _nextId = 0;
  }

  List<Json> rows(String table) => _tables[table]!.rows;

  /// Adds rows as the database owner.
  void seed(String table, List<Json> rows) {
    for (final row in rows) {
      _insert(table, _tables[table]!, row);
    }
  }

  // ---- Reading the SQL ----

  void _readSql(String source) {
    final sql = source.replaceAll(RegExp(r'--[^\n]*'), '');
    for (final match in RegExp(
      r'create table if not exists public\.(\w+) \((.*?)\n\);',
      dotAll: true,
    ).allMatches(sql)) {
      final table = _tables.putIfAbsent(match[1]!, _Table.new);
      for (final part in _splitTop(match[2]!)) {
        _readColumn(table, part);
      }
    }
    for (final match in RegExp(
      r'alter table (?:if exists )?(?:only )?public\.(\w+)([^;]*);',
      dotAll: true,
    ).allMatches(sql)) {
      final table = _tables[match[1]!];
      if (table == null) continue;
      for (final part in _splitTop(match[2]!)) {
        final added =
            RegExp(r'^add column (?:if not exists )?(.*)$', dotAll: true)
                .firstMatch(part);
        if (added != null) _readColumn(table, added[1]!);
        final dropped =
            RegExp(r'^drop column (?:if exists )?(\w+)').firstMatch(part);
        if (dropped != null) table.columns.remove(dropped[1]);
        final loose =
            RegExp(r'^alter column (\w+) drop not null').firstMatch(part);
        if (loose != null) table.columns[loose[1]]?.required = false;
      }
    }
    for (final match in RegExp(
      r'create unique index if not exists \w+\s+on public\.(\w+)\s*\(([^;]*?)\)\s*(where[^;]*)?;',
      dotAll: true,
    ).allMatches(sql)) {
      // Rules on expressions or some rows only, except "where x is not null",
      // are left out.
      final columns = match[2]!.split(',').map((c) => c.trim()).toList();
      final where = match[3] ?? '';
      if (columns.every(RegExp(r'^\w+$').hasMatch) &&
          (where.isEmpty || where.contains('is not null'))) {
        _tables[match[1]!]?.unique.add(columns);
      }
    }
    for (final match in RegExp(
      r'create policy (?:"[^"]+"|\w+) on public\.(\w+)([^;]*);',
      dotAll: true,
    ).allMatches(sql)) {
      _allow(match[1]!, match[2]!);
    }
    for (final match in RegExp(
      r'array\[([^\]]*)\]\s*loop(.*?)end loop',
      dotAll: true,
    ).allMatches(sql)) {
      final names = RegExp(r"'(\w+)'").allMatches(match[1]!).map((m) => m[1]!);
      for (final name in names) {
        if (match[2]!.contains('grant select, insert, update, delete')) {
          _tables[name]?.revoked = false;
        }
        if (match[2]!.contains('create policy')) {
          _allow(name, match[2]!.substring(match[2]!.indexOf('create policy')));
        }
      }
    }
    for (final match in RegExp(
      r'revoke all on (?:table )?public\.(\w+) from[^;]*authenticated',
    ).allMatches(sql)) {
      _tables[match[1]!]?.revoked = true;
    }
  }

  void _allow(String name, String rule) {
    final table = _tables[name];
    final command =
        RegExp(r'for (all|select|insert|update|delete)').firstMatch(rule)?[1];
    if (table == null || command == null) return;
    table.ownerMay.addAll(
      command == 'all'
          ? const <String>{'select', 'insert', 'update', 'delete'}
          : <String>{command},
    );
    if (rule.contains('user_id is null') || rule.contains('using (true)')) {
      table.sharedRows = true;
    }
  }

  static List<String> _splitTop(String text) {
    final parts = <String>[];
    var depth = 0;
    var start = 0;
    for (var i = 0; i < text.length; i++) {
      final char = text[i];
      if (char == '(' || char == '[') depth++;
      if (char == ')' || char == ']') depth--;
      if (char == ',' && depth == 0) {
        parts.add(text.substring(start, i));
        start = i + 1;
      }
    }
    parts.add(text.substring(start));
    return parts
        .map((p) => p.trim().replaceAll(RegExp(r'\s+'), ' '))
        .where((p) => p.isNotEmpty)
        .toList();
  }

  void _readColumn(_Table table, String line) {
    final group =
        RegExp(r'^(?:constraint \w+ )?(?:unique|primary key) ?\(([^)]*)\)')
            .firstMatch(line);
    if (group != null) {
      table.unique.add(group[1]!.split(',').map((c) => c.trim()).toList());
      return;
    }
    if (RegExp(r'^(check|constraint|foreign)\b').hasMatch(line)) return;
    final parts =
        RegExp(r'^(\w+) (\w+(?:\([\d, ]+\))?(?:\[\])?)(.*)$').firstMatch(line);
    if (parts == null) return;
    final name = parts[1]!;
    if (table.columns.containsKey(name)) return;
    final rest = parts[3]!;
    final fallback =
        RegExp(r"default ('(?:[^']|'')*'(?:::[\w\[\]]+)?|[\w.]+(?:\(\))?)")
            .firstMatch(rest)?[1];
    final isKey = rest.contains('primary key');
    table.columns[name] = _Column(parts[2]!, fallback,
        required: isKey || rest.contains('not null'));
    if (isKey || RegExp(r'\bunique\b').hasMatch(rest)) {
      table.unique.add(<String>[name]);
    }
    final link = RegExp(
            r'references public\.(\w+) ?\(id\)(?: on delete (cascade|set null))?')
        .firstMatch(rest);
    if (link != null) {
      table.links.add(_Link(name, link[1]!, cascade: link[2] == 'cascade'));
    }
  }

  // ---- Values ----

  String newId() =>
      '10000000-0000-4000-8000-${'${++_nextId}'.padLeft(12, '0')}';

  Object? _default(_Column column) {
    final sql = column.defaultSql;
    if (sql == null || sql == 'null') return null;
    if (sql.startsWith('gen_random_uuid')) return newId();
    if (sql.startsWith('now')) return _stored(column, now.toIso8601String());
    final text =
        RegExp("^'((?:[^']|'')*)'").firstMatch(sql)?[1]?.replaceAll("''", "'");
    if (text == null) return jsonDecode(sql);
    if (column.type.endsWith('[]')) return <Object?>[];
    return column.type == 'jsonb' ? jsonDecode(text) : text;
  }

  /// A value as PostgREST would print it back.
  Object? _stored(_Column column, Object? value) {
    if (value == null) return null;
    final type = column.type;
    if (type == 'timestamptz') {
      final at = DateTime.parse('$value').toUtc();
      final second = at.toIso8601String().substring(0, 19);
      final micros = at.millisecond * 1000 + at.microsecond;
      final part = micros == 0
          ? ''
          : '.${'$micros'.padLeft(6, '0').replaceFirst(RegExp(r'0+$'), '')}';
      return '$second$part+00:00';
    }
    if (type == 'date') return '$value'.substring(0, 10);
    if (type == 'time') return '$value'.length == 5 ? '$value:00' : '$value';
    final whole = <String>{'integer', 'bigint', 'smallint'}.contains(type);
    if (whole && (value is! num || value != value.truncate())) {
      throw _Refused(
          400, '22P02', 'invalid input syntax for type $type: "$value"');
    }
    if (type == 'uuid' &&
        !RegExp(r'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$',
                caseSensitive: false)
            .hasMatch('$value')) {
      throw _Refused(
          400, '22P02', 'invalid input syntax for type uuid: "$value"');
    }
    if (type == 'boolean' && value is! bool) {
      throw _Refused(400, '22P02', 'invalid input syntax for type boolean');
    }
    if (type == 'text' && value is! String) return jsonEncode(value);
    return value;
  }

  Json _clean(String name, _Table table, Json values) => <String, Object?>{
        for (final MapEntry(:key, :value) in values.entries)
          key: _stored(
            table.columns[key] ??
                (throw _Refused(
                    400, 'PGRST204', "No column '$key' in '$name'")),
            value,
          ),
      };

  void _checkRow(_Table table, Json row) {
    for (final MapEntry(:key, :value) in table.columns.entries) {
      if (value.required && row[key] == null) {
        throw _Refused(400, '23502', 'null value in column "$key"');
      }
    }
    for (final columns in table.unique) {
      if (columns.any((c) => row[c] == null)) continue;
      final twin = table.rows.any(
        (other) =>
            !identical(other, row) && columns.every((c) => other[c] == row[c]),
      );
      if (twin) throw _Refused(409, '23505', 'duplicate key value');
    }
  }

  Json _insert(String name, _Table table, Json values) {
    final clean = _clean(name, table, values);
    final row = <String, Object?>{
      for (final MapEntry(:key, :value) in table.columns.entries)
        key: clean.containsKey(key) ? clean[key] : _default(value),
    };
    _checkRow(table, row);
    table.rows.add(row);
    // Time passes between rows, so sorting by creation time means something.
    now = now.add(const Duration(milliseconds: 1));
    return row;
  }

  void _remove(String name, List<Json> gone) {
    final table = _tables[name]!;
    table.rows =
        table.rows.where((r) => !gone.any((g) => identical(g, r))).toList();
    final ids = gone.map((g) => g['id']).nonNulls.toSet();
    for (final MapEntry(key: child, value: other) in _tables.entries) {
      for (final link in other.links.where((l) => l.parent == name)) {
        final linked =
            other.rows.where((r) => ids.contains(r[link.column])).toList();
        if (linked.isEmpty) continue;
        if (link.cascade) {
          _remove(child, linked);
        } else {
          for (final row in linked) {
            row[link.column] = null;
          }
        }
      }
    }
  }

  // ---- HTTP ----

  Future<Response> handle(Request request) async {
    final path = '/${request.url.path}';
    final bearer =
        (request.headers['authorization'] ?? '').replaceFirst('Bearer ', '');
    seen.add((
      method: request.method,
      path: path,
      bearer: bearer,
      apiKey: request.headers['apikey'] ?? '',
    ));
    final text = await request.readAsString();
    final body = text.isEmpty ? null : jsonDecode(text);
    try {
      if (path == '/auth/v1/user') return _user(bearer);
      if (path == '/auth/v1/token') return _signIn(body! as Json);
      if (path.startsWith('/storage/v1/')) {
        return _storage(path, request.method, body);
      }
      final user = bearer == serviceKey ? null : testUsers[bearer]?.id;
      if (user == null && bearer != serviceKey) {
        return _json(401,
            <String, Object?>{'code': 'PGRST301', 'message': 'JWT invalid'});
      }
      if (path.startsWith('/rest/v1/rpc/')) {
        return _json(200, _rpc(path.split('/').last, body! as Json, user));
      }
      return _table(request, path.split('/').last, body, user);
    } on _Refused catch (error) {
      return _json(
        error.status,
        <String, Object?>{'code': error.code, 'message': error.message},
      );
    }
  }

  static Response _json(int status, Object? body,
          [Map<String, String>? headers]) =>
      Response(
        status,
        body: jsonEncode(body),
        headers: <String, String>{
          'content-type': 'application/json',
          ...?headers
        },
      );

  Response _user(String bearer) {
    final user = testUsers[bearer];
    return user == null
        ? _json(401, <String, Object?>{'message': 'invalid JWT'})
        : _json(200, <String, Object?>{'id': user.id, 'email': user.email});
  }

  Response _signIn(Json body) {
    final MapEntry(key: token, value: user) = testUsers.entries.firstWhere(
      (u) => u.value.email == body['email'],
    );
    return body['password'] == testPassword
        ? _json(200, <String, Object?>{
            'access_token': token,
            'token_type': 'bearer',
            'expires_in': 3600,
            'refresh_token': 'refresh',
            'user': <String, Object?>{'id': user.id, 'email': user.email},
          })
        : _json(400, <String, Object?>{
            'code': 'invalid_credentials',
            'message': 'Invalid login credentials',
          });
  }

  Response _storage(String path, String method, Object? body) {
    const upload = '/storage/v1/object/upload/sign/';
    if (path.startsWith(upload)) {
      final key = path.substring(upload.length);
      uploads.add(key);
      return _json(200, <String, Object?>{
        'url': '/object/upload/sign/$key?token=upload-token',
      });
    }
    const info = '/storage/v1/object/info/';
    if (path.startsWith(info)) {
      final found = uploads.contains(path.substring(info.length));
      return _json(found ? 200 : 404, <String, Object?>{'name': path});
    }
    if (path.startsWith('/storage/v1/object/sign/')) {
      final key = path.substring('/storage/v1/object/sign/'.length);
      return key.contains('/')
          ? _json(200,
              <String, Object?>{'signedURL': '/object/sign/$key?token=read'})
          : _json(200, <Object?>[
              for (final name in (body! as Json)['paths']! as List<Object?>)
                <String, Object?>{
                  'path': name,
                  'error': null,
                  'signedURL': '/object/sign/$key/$name?token=read',
                },
            ]);
    }
    if (path.startsWith('/storage/v1/object/list/')) {
      final bucket = path.split('/').last;
      final ask = body! as Json;
      final folder = '$bucket/${ask['prefix']}/';
      return _json(200, <Object?>[
        for (final key in uploads)
          if (key.startsWith(folder) &&
              key.substring(folder.length).contains('${ask['search'] ?? ''}'))
            <String, Object?>{
              'name': key.substring(folder.length),
              'id': newId()
            },
      ]);
    }
    if (method == 'DELETE') return _json(200, <Object?>[]);
    throw StateError('The fake has no storage route for $method $path');
  }

  Response _table(Request request, String name, Object? body, String? user) {
    final table =
        _tables[name] ?? (throw _Refused(404, 'PGRST205', 'No table $name'));
    if (brokenTable == name) throw _Refused(500, 'XX000', 'internal error');
    final prefer = request.headers['prefer'] ?? '';
    final query = request.url.queryParametersAll;
    final command = switch (request.method) {
      'GET' || 'HEAD' => 'select',
      'POST' => 'insert',
      'PATCH' => 'update',
      'DELETE' => 'delete',
      _ => throw StateError('No ${request.method}'),
    };
    if (user != null && table.revoked) {
      throw _Refused(403, '42501', 'permission denied for table $name');
    }
    bool mine(Json row, String command) {
      if (user == null) return true;
      if (!table.ownerMay.contains(command)) return false;
      final owner =
          row[table.columns.containsKey('user_id') ? 'user_id' : 'id'];
      return owner == user || table.sharedRows && command == 'select';
    }

    List<Json> matching() => table.rows
        .where((r) => mine(r, command) && _matches(table, r, query))
        .toList();

    var result = <Json>[];
    switch (command) {
      case 'select':
        result = _sorted(matching(), query['order']?.first);
        final total = result.length;
        final offset = int.parse(query['offset']?.first ?? '0');
        final limit = int.parse(query['limit']?.first ?? '1000');
        result = result.skip(offset).take(limit > 1000 ? 1000 : limit).toList();
        if (request.method == 'HEAD') {
          return Response(200,
              headers: <String, String>{'content-range': '*/$total'});
        }
      case 'insert':
        final key = query['on_conflict']?.first.split(',');
        for (final item in body is List ? body : <Object?>[body]) {
          final values = _clean(name, table, item! as Json);
          if (!mine(values, 'insert')) {
            throw _Refused(403, '42501', 'new row violates row-level security');
          }
          final target = key ??
              (prefer.contains('resolution=')
                  ? table.unique.first
                  : const <String>[]);
          final existing = target.isEmpty
              ? null
              : table.rows
                  .where((r) => target.every((c) => r[c] == values[c]))
                  .firstOrNull;
          if (key != null &&
              !table.unique.any((u) =>
                  u.toSet().containsAll(key) && u.length == key.length)) {
            throw _Refused(
                400, '42P10', 'no unique constraint for ON CONFLICT');
          }
          if (existing == null) {
            result.add(_insert(name, table, values));
          } else if (prefer.contains('merge-duplicates')) {
            if (!mine(existing, 'update')) {
              throw _Refused(403, '42501', 'row-level security on update');
            }
            existing.addAll(values);
            result.add(existing);
          } else if (!prefer.contains('ignore-duplicates')) {
            throw _Refused(409, '23505', 'duplicate key value');
          }
        }
      case 'update':
        result = matching();
        final values = _clean(name, table, body! as Json);
        for (final row in result) {
          final before = <String, Object?>{...row};
          row.addAll(values);
          try {
            if (!mine(row, 'update')) {
              throw _Refused(403, '42501', 'row-level security on update');
            }
            _checkRow(table, row);
          } on _Refused {
            row.addAll(before);
            rethrow;
          }
        }
      case 'delete':
        result = matching();
        _remove(name, result);
    }

    if (command != 'select' && !prefer.contains('return=representation')) {
      return Response(
        command == 'insert' ? 201 : 204,
        headers: <String, String>{
          if (prefer.contains('count=exact'))
            'content-range': '*/${result.length}',
        },
      );
    }
    final wanted = query['select']?.first ?? '*';
    final columns =
        wanted == '*' ? null : wanted.split(',').map((c) => c.trim()).toList();
    final shown = <Json>[
      for (final row in result)
        columns == null
            ? row
            : <String, Object?>{
                for (final column in columns)
                  column: table.columns.containsKey(column)
                      ? row[column]
                      : throw _Refused(
                          400, '42703', 'column $name.$column does not exist'),
              },
    ];
    if ((request.headers['accept'] ?? '').contains('vnd.pgrst.object')) {
      if (shown.length != 1) {
        throw _Refused(406, 'PGRST116',
            'Cannot coerce the result to a single JSON object');
      }
      return _json(200, shown.single);
    }
    return _json(command == 'insert' ? 201 : 200, shown);
  }

  bool _matches(_Table table, Json row, Map<String, List<String>> query) {
    const other = <String>{
      'select',
      'order',
      'limit',
      'offset',
      'on_conflict',
      'columns',
    };
    for (final MapEntry(key: column, value: filters) in query.entries) {
      if (other.contains(column)) continue;
      final type = table.columns[column] ??
          (throw _Refused(400, '42703', 'No column $column'));
      for (final filter in filters) {
        if (!_passes(type, row[column], filter)) return false;
      }
    }
    return true;
  }

  bool _passes(_Column column, Object? value, String filter) {
    if (filter.startsWith('not.')) {
      return !_passes(column, value, filter.substring(4));
    }
    final dot = filter.indexOf('.');
    final op = filter.substring(0, dot);
    final raw = filter.substring(dot + 1);
    if (op == 'is') return raw == 'null' ? value == null : '$value' == raw;
    Object? read(String text) => value is num
        ? num.parse(text)
        : column.type == 'timestamptz' ||
                column.type == 'date' ||
                column.type == 'uuid'
            ? '${_stored(column, text)}'
            : text;
    if (op == 'in') {
      return RegExp(r'"((?:[^"\\]|\\.)*)"|([^,()]+)')
          .allMatches(raw)
          .any((m) => read(m[1] ?? m[2]!) == value);
    }
    if (value == null) return false;
    final order = _compare(value is bool ? '$value' : value, read(raw)!);
    return switch (op) {
      'eq' => order == 0,
      'neq' => order != 0,
      'gt' => order > 0,
      'gte' => order >= 0,
      'lt' => order < 0,
      'lte' => order <= 0,
      _ => throw StateError('The fake has no filter $op'),
    };
  }

  static int _compare(Object a, Object b) =>
      a is num && b is num ? a.compareTo(b) : '$a'.compareTo('$b');

  List<Json> _sorted(List<Json> rows, String? order) {
    if (order == null) return rows;
    final keys = order.split(',').map((k) => k.split('.')).toList();
    return stableSorted(rows, (a, b) {
      for (final key in keys) {
        final x = a[key.first];
        final y = b[key.first];
        final down = key.contains('desc');
        if (x == null || y == null) {
          if (x == y) continue;
          final nullsFirst =
              key.contains('nullsfirst') || down && !key.contains('nullslast');
          return (x == null) == nullsFirst ? -1 : 1;
        }
        final result =
            _compare(x is bool ? (x ? 1 : 0) : x, y is bool ? (y ? 1 : 0) : y);
        if (result != 0) return down ? -result : result;
      }
      return 0;
    });
  }

  // ---- RPCs, following supabase/migrations ----

  Object? _rpc(String name, Json args, String? user) {
    if (name == 'consume_usage') {
      if (user != null) throw _Refused(403, '42501', 'permission denied');
      final table = _tables['usage_counters']!;
      final saved = table.rows
          .where((r) =>
              r['user_id'] == args['p_user_id'] &&
              r['day'] == args['p_day'] &&
              r['kind'] == args['p_kind'])
          .firstOrNull;
      if (saved == null) {
        _insert('usage_counters', table, <String, Object?>{
          'user_id': args['p_user_id'],
          'day': args['p_day'],
          'kind': args['p_kind'],
          'count': 1,
        });
        return 1;
      }
      final used = saved['count']! as int;
      if (used >= (args['p_limit']! as int)) return -1;
      return saved['count'] = used + 1;
    }
    if (user == null) throw _raise('UNAUTHORIZED: Authentication required.');
    return <Json>[
      switch (name) {
        'adjust_account_balance_atomic' => _adjust(args, user),
        'record_goal_deposit_atomic' => _moveSavings(args, user, deposit: true),
        'record_goal_withdrawal_atomic' =>
          _moveSavings(args, user, deposit: false),
        'record_debt_payment_atomic' => _payDebt(args, user),
        _ => throw _Refused(404, 'PGRST202', 'No function $name'),
      },
    ];
  }

  static _Refused _raise(String message) => _Refused(400, 'P0001', message);

  Json _owned(String table, Object? id, String user, String error) =>
      rows(table)
          .where((r) => r['id'] == id && r['user_id'] == user)
          .firstOrNull ??
      (throw _raise('$error: Not found.'));

  String _noon(Object? date, [String time = '12:00']) =>
      '${date}T${time.length == 5 ? '$time:00' : time}+08:00';

  String? _reference(Object? value) {
    final text = '${value ?? ''}'.trim();
    return text.isEmpty ? null : text;
  }

  Json _adjust(Json args, String user) {
    final id = args['p_account_id'];
    final account = _owned('accounts', id, user, 'ACCOUNT_NOT_FOUND');
    var before = account['opening_balance_centavos']! as int;
    for (final t in rows('transactions')) {
      if (t['user_id'] != user || t['deleted_at'] != null) continue;
      final amount = t['amount_centavos']! as int;
      final direction = t['direction'];
      if (t['account_id'] == id) {
        final into = direction == 'in' ||
            direction == 'inflow' ||
            direction == null && t['type'] == 'income';
        before += into ? amount : -amount;
      } else if (t['to_account_id'] == id) {
        before += amount;
      }
    }
    final target = args['p_target_balance_centavos']! as int;
    final delta = target - before;
    Object? made;
    if (delta != 0) {
      made =
          _insert('transactions', _tables['transactions']!, <String, Object?>{
        'user_id': user,
        'account_id': id,
        'type': 'adjustment',
        'direction': delta > 0 ? 'in' : 'out',
        'amount_centavos': delta.abs(),
        'description': 'Balance adjustment',
        'category': 'others',
        'source': 'manual',
        'note': args['p_note'] ?? 'Manual balance confirmation',
        'occurred_at': _noon(args['p_confirmed_date']),
      })['id'];
    }
    account['last_confirmed_date'] = args['p_confirmed_date'];
    return <String, Object?>{
      'adjustment_transaction_id': made,
      'previous_balance_centavos': before,
      'new_balance_centavos': target,
      'delta_centavos': delta,
    };
  }

  int _saved(Object? goal) =>
      rows('goal_deposits').where((d) => d['goal_id'] == goal).fold(
          0,
          (sum, d) =>
              sum +
              (d['amount_centavos']! as int) *
                  (d['kind'] == 'withdrawal' ? -1 : 1));

  Json _moveSavings(Json args, String user, {required bool deposit}) {
    final word = deposit ? 'deposit' : 'withdrawal';
    final goal =
        _owned('savings_goals', args['p_goal_id'], user, 'GOAL_NOT_FOUND');
    final reference = _reference(args['p_external_ref']);
    final target = goal['target_centavos']! as int;
    Json answer(Json row, int total) => <String, Object?>{
          '${word}_id': row['id'],
          'transaction_id': row['transaction_id'],
          'total_saved_centavos': total,
          'goal_completed': total >= target,
        };
    final again = rows('goal_deposits')
        .where((d) =>
            reference != null &&
            d['external_ref'] == reference &&
            d['kind'] == word)
        .firstOrNull;
    if (again != null) return answer(again, _saved(again['goal_id']));
    final amount = args['p_amount_centavos']! as int;
    final before = _saved(goal['id']);
    if (!deposit && amount > before) {
      throw _raise('INSUFFICIENT_SAVINGS: Too much.');
    }
    final other = args[deposit ? 'p_from_account_id' : 'p_to_account_id'];
    final backing = args['p_backing_account_id'];
    final date = args['p_${word}_date'];
    Object? made;
    if (other != null && backing != null && other != backing) {
      _owned('accounts', other, user, 'ACCOUNT_NOT_FOUND');
      _owned('accounts', backing, user, 'ACCOUNT_NOT_FOUND');
      made =
          _insert('transactions', _tables['transactions']!, <String, Object?>{
        'user_id': user,
        'account_id': deposit ? other : backing,
        'to_account_id': deposit ? backing : other,
        'type': 'transfer',
        'direction': null,
        'amount_centavos': amount,
        'description':
            'Savings ${deposit ? 'transfer' : 'withdrawal'}: ${goal['title']}',
        'category': 'others',
        'external_ref': reference,
        'source': 'system',
        'occurred_at': _noon(date),
      })['id'];
    }
    final row =
        _insert('goal_deposits', _tables['goal_deposits']!, <String, Object?>{
      'user_id': user,
      'goal_id': goal['id'],
      'amount_centavos': amount,
      'kind': word,
      'date': date,
      'from_account':
          args[deposit ? 'p_from_account_name' : 'p_to_account_name'] ??
              goal['backing_account'],
      'transaction_id': made,
      'external_ref': reference,
      'created_at': now.millisecondsSinceEpoch,
    });
    final total = _saved(goal['id']);
    if (deposit ? total >= target : total < target) {
      goal['is_completed'] = deposit;
    }
    return answer(row, total);
  }

  Json _payDebt(Json args, String user) {
    final debt = _owned('debts', args['p_debt_id'], user, 'DEBT_NOT_FOUND');
    final reference = _reference(args['p_external_ref']);
    final total = debt['total_centavos']! as int;
    int left() =>
        total -
        rows('debt_payments')
            .where((p) => p['debt_id'] == debt['id'])
            .fold<int>(0, (sum, p) => sum + (p['amount_centavos']! as int));
    Json answer(Json row) => <String, Object?>{
          'payment_id': row['id'],
          'transaction_id': row['transaction_id'],
          'remaining_centavos': left(),
          'debt_settled': left() == 0,
        };
    final again = rows('debt_payments')
        .where((p) => reference != null && p['external_ref'] == reference)
        .firstOrNull;
    if (again != null) return answer(again);
    final amount = args['p_amount_centavos']! as int;
    if (amount > left()) throw _raise('OVERPAYMENT_NOT_ALLOWED: Too much.');
    final account = args['p_account_id'];
    Object? made;
    if (account != null) {
      _owned('accounts', account, user, 'ACCOUNT_NOT_FOUND');
      made =
          _insert('transactions', _tables['transactions']!, <String, Object?>{
        'user_id': user,
        'account_id': account,
        'type': 'debt_payment',
        'direction': null,
        'amount_centavos': amount,
        'description': 'Debt payment: ${debt['title']}',
        'category': 'bills',
        'external_ref': reference,
        'source': 'system',
        'occurred_at': _noon(args['p_payment_date'],
            _reference(args['p_payment_time']) ?? '12:00'),
      })['id'];
    }
    final row =
        _insert('debt_payments', _tables['debt_payments']!, <String, Object?>{
      'user_id': user,
      'debt_id': debt['id'],
      'amount_centavos': amount,
      'date': args['p_payment_date'],
      'time': args['p_payment_time'],
      'channel': _reference(args['p_channel']) ?? 'GCash',
      'paid_from_account': args['p_paid_from_account'],
      'transaction_id': made,
      'external_ref': reference,
      'created_at': now.millisecondsSinceEpoch,
    });
    if (left() == 0) debt['was_completed'] = true;
    return answer(row);
  }
}

/// Starts a scenario: an empty database, its clock, and its first rows.
void resetFake(FakeSupabase fake, Json scenario) {
  fake
    ..reset()
    ..now = DateTime.parse(scenario.text('now'));
  final seed = scenario['seed'];
  if (seed is Map) {
    for (final MapEntry(:key, :value) in seed.entries) {
      fake.seed('$key', jsonRows(value));
    }
  }
}
