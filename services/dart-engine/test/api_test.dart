import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:chestlist_dart_engine/src/api.dart';
import 'package:chestlist_dart_engine/src/config.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf.dart';
import 'package:test/test.dart';

import 'support/fake_supabase.dart';
import 'support/test_server.dart';

const String _finances = '/api/v1/finances';

/// Tables no person may reach, and the two ledgers only the server may write.
/// Everything else must be asked for with the person's own JWT.
const Set<String> _serverTables = <String>{
  'achievements',
  'app_secrets',
  'calendar_feeds',
  'cravings',
  'diary_entries',
  'future_letters',
  'health_integrations',
  'health_sync_tokens',
  'notes_security',
  'notes_unlock_sessions',
  'push_subscriptions',
  'reminder_log',
  'reward_events',
  'user_inventory',
};

void main() {
  final fake = FakeSupabase('../..');
  late TestServer server;

  setUp(() {
    fake
      ..reset()
      ..now = DateTime.utc(2026, 7, 15, 4);
    server = TestServer(fake);
  });

  Future<String> codeOf(Response response) async =>
      ((await response.json())['error']! as Json).text('code');

  group('sign-in', () {
    const pages = <String>[
      '$_finances/snapshot',
      '/api/v1/planner/dashboard',
      '/api/v1/tasks',
      '/api/v1/habits',
      '/api/v1/checkins/day',
      '/api/v1/compass/goals',
      '/api/v1/companion',
      '/api/v1/reminders',
      '/api/v1/energy-cycle/dashboard',
      '/api/v1/integrations/huawei/status',
      '/api/v1/integrations/intervals/status',
      '/api/v1/notes/entries',
      '/api/v1/notes/pin-status',
      '/api/v1/export',
      '/api/v1/bookshelf/years',
      '/api/v1/library',
      '/api/v1/learning/courses',
      '/api/v1/bucket',
      '/api/v1/achievements',
      '/api/v1/cravings',
      '/api/v1/letters/2026',
      '/api/v1/ai/trending-songs',
      '/api/song-preview',
    ];

    test('is required on every group, before the database is touched',
        () async {
      for (final page in pages) {
        for (final header in const <String?>[
          null,
          'Bearer ',
          'Basic abc',
          'jwt-ana'
        ]) {
          final response = await server.send(
            'GET',
            page,
            as: null,
            headers: <String, String>{
              if (header != null) 'authorization': header
            },
          );
          expect(response.statusCode, 401, reason: '$page $header');
          expect(await codeOf(response), 'UNAUTHORIZED');
        }
      }
      expect(fake.seen, isEmpty);
    });

    test('with a refused token gives INVALID_SESSION and no data', () async {
      for (final page in pages) {
        final response = await server.send('GET', page, as: 'jwt-forged');
        expect(response.statusCode, 401, reason: page);
        expect(await codeOf(response), 'INVALID_SESSION');
      }
      expect(fake.seen.map((r) => r.path).toSet(), <String>{'/auth/v1/user'});
    });

    test('does not accept the server key as a person', () async {
      final response =
          await server.send('GET', '$_finances/snapshot', as: serviceKey);
      expect(response.statusCode, 401);
    });

    test('ignores a user id in the body', () async {
      await server.send(
        'POST',
        '/api/v1/tasks',
        body: <String, Object?>{
          'title': 'Mine',
          'userId': testUsers['jwt-ben']!.id
        },
      );
      expect(fake.rows('tasks').single['user_id'], testUsers['jwt-ana']!.id);
    });
  });

  group('row level security', () {
    test("every table of the person's own is asked for with their JWT",
        () async {
      final recorded = jsonDecode(
        File('test/fixtures/route_parity.json').readAsStringSync(),
      ) as Json;
      // Every recorded request made by Ana, without the outside services.
      for (final scenario in recorded.rows('scenarios')) {
        for (final step in scenario.rows('steps')) {
          if ((step['headers']! as Json)['authorization'] != 'Bearer jwt-ana') {
            continue;
          }
          await server.send(
            step.text('method'),
            step.text('url').replaceAll(
                  RegExp(r'\{\{.*?\}\}'),
                  '10000000-0000-4000-8000-000000000001',
                ),
            body: step['body'],
          );
        }
      }
      final data =
          fake.seen.where((r) => r.path.startsWith('/rest/v1/')).toList();
      expect(data.length, greaterThan(200));
      for (final call in data) {
        final table = call.path.split('/').last;
        if (call.bearer == serviceKey) {
          expect(
            <String>{..._serverTables, 'consume_usage'},
            contains(table),
            reason: '${call.method} ${call.path} used the server key',
          );
        } else {
          expect(call.bearer, 'jwt-ana', reason: call.path);
          expect(call.apiKey, anonKey, reason: call.path);
        }
      }
      final asPerson = data
          .where((r) => r.bearer == 'jwt-ana')
          .map((r) => r.path.split('/').last);
      expect(
        asPerson,
        containsAll(<String>[
          'transactions',
          'record_goal_deposit_atomic',
          'tasks',
          'habits',
          'daily_checkins',
          'fitness_activities',
          'fitness_settings',
          'daily_movement',
          'reminder_settings',
          'cycle_logs',
          'memory_books',
          'books',
          'courses',
          'bucket_items',
        ]),
      );
    });

    test("one person cannot read, change or remove another's rows", () async {
      final made = await (await server.send(
        'POST',
        '/api/v1/tasks',
        body: const <String, Object?>{'title': 'Private'},
      ))
          .json();
      final id = ((made['data']! as Json)['task']! as Json).text('id');
      final list =
          await (await server.send('GET', '/api/v1/tasks', as: 'jwt-ben'))
              .json();
      expect((list['data']! as Json)['tasks'], isEmpty);
      for (final (method, body) in <(String, Object?)>[
        ('PATCH', const <String, Object?>{'title': 'Taken'}),
        ('DELETE', null),
      ]) {
        final response = await server.send(method, '/api/v1/tasks/$id',
            as: 'jwt-ben', body: body);
        expect(response.statusCode, 404, reason: method);
      }
      expect(fake.rows('tasks').single['title'], 'Private');
    });

    test('the migration opens exactly the five tables to their owners', () {
      final sql = File(
        '../../supabase/migrations/20270102000100_owner_rls_for_dart_api.sql',
      ).readAsStringSync();
      final tables = RegExp(r'array\[([^\]]*)\]').firstMatch(sql)![1]!;
      expect(
        RegExp(r"'(\w+)'").allMatches(tables).map((m) => m[1]),
        unorderedEquals(<String>[
          'daily_checkins',
          'fitness_activities',
          'fitness_settings',
          'daily_movement',
          'reminder_settings',
        ]),
      );
      expect(sql, contains('with check ((select auth.uid()) = user_id)'));
      expect(sql, isNot(contains('using (true)')));
    });
  });

  group('money', () {
    test('the snapshot holds every transaction, past one database page',
        () async {
      fake.seed('transactions', <Json>[
        for (var i = 0; i < 2345; i++)
          <String, Object?>{
            'user_id': testUsers['jwt-ana']!.id,
            'type': 'expense',
            'amount_centavos': 101,
            'description': 'Row $i',
            'occurred_at':
                DateTime.utc(2024).add(Duration(hours: i)).toIso8601String(),
          },
      ]);
      final answer =
          await (await server.send('GET', '$_finances/snapshot')).json();
      final all = (answer['data']! as Json).rows('transactions');
      expect(all.length, 2345);
      expect(all.map((t) => t['id']).toSet().length, 2345);
      expect(
          sumCentavos(all.map((t) => t.whole('amountCentavos'))), 2345 * 101);
    });

    test('fractions of a centavo are refused everywhere', () async {
      for (final (path, body) in <(String, Json)>[
        (
          '/transactions',
          const <String, Object?>{
            'type': 'expense',
            'direction': 'outflow',
            'description': 'x',
            'amountCentavos': 10.01,
          }
        ),
        (
          '/accounts',
          const <String, Object?>{
            'name': 'x',
            'type': 'bank',
            'openingBalanceCentavos': 0.1,
          }
        ),
        (
          '/debts',
          const <String, Object?>{
            'title': 'x',
            'dueDate': '2026-08-01',
            'totalCentavos': 99.99,
          }
        ),
      ]) {
        final response =
            await server.send('POST', '$_finances$path', body: body);
        expect(response.statusCode, 400, reason: path);
      }
      expect(fake.rows('transactions'), isEmpty);
    });
  });

  group('Idempotency-Key', () {
    const key = <String, String>{'idempotency-key': 'tap-1'};

    test('a double tap makes one row and gives the same answer', () async {
      final answers = await Future.wait(<Future<Response>>[
        for (var i = 0; i < 2; i++)
          server.send(
            'POST',
            '/api/v1/tasks',
            headers: key,
            body: const <String, Object?>{'title': 'Once'},
          ),
      ]);
      expect(fake.rows('tasks').length, 1);
      expect(await answers[0].readAsString(), await answers[1].readAsString());
      expect(answers[1].headers['idempotency-replayed'], 'true');
    });

    test('belongs to one person and one body', () async {
      for (final (who, title) in const <(String, String)>[
        ('jwt-ana', 'A'),
        ('jwt-ana', 'B'),
        ('jwt-ben', 'A'),
      ]) {
        await server.send(
          'POST',
          '/api/v1/tasks',
          as: who,
          headers: key,
          body: <String, Object?>{'title': title},
        );
      }
      expect(fake.rows('tasks').length, 3);
    });

    test('a failed try can be repeated', () async {
      fake.brokenTable = 'tasks';
      const body = <String, Object?>{'title': 'Retry'};
      final first =
          await server.send('POST', '/api/v1/tasks', headers: key, body: body);
      expect(first.statusCode, 500);
      fake.brokenTable = null;
      final again =
          await server.send('POST', '/api/v1/tasks', headers: key, body: body);
      expect(again.statusCode, 201);
    });

    test('money moves once even after a restart', () async {
      const body = <String, Object?>{
        'type': 'expense',
        'direction': 'outflow',
        'amountCentavos': 5000,
        'description': 'Fare',
      };
      for (var start = 0; start < 2; start++) {
        final response = await TestServer(fake)
            .send('POST', '$_finances/transactions', headers: key, body: body);
        expect(response.statusCode, 201);
      }
      expect(fake.rows('transactions').length, 1);
    });
  });

  group('limits and errors', () {
    test('database failures hide their details', () async {
      fake.brokenTable = 'habits';
      final response = await server.send('GET', '/api/v1/habits');
      final text = await response.readAsString();
      expect(response.statusCode, 500);
      expect(text, contains('HABITS_LIST_ERROR'));
      expect(text, isNot(contains('internal error')));
    });

    test('a body over 64 KB is refused', () async {
      final response = await server.send(
        'POST',
        '/api/v1/tasks',
        body: <String, Object?>{'title': 'x' * 70000},
      );
      expect(response.statusCode, 413);
      expect(fake.rows('tasks'), isEmpty);
    });

    test('an unknown address answers in JSON', () async {
      final response = await server.send('GET', '/api/v1/nothing');
      expect(response.statusCode, 404);
      expect(await codeOf(response), 'NOT_FOUND');
    });

    test('too many requests get 429 with Retry-After', () async {
      final limited = TestServer(
        fake,
        rateLimits: true,
        env: const <String, String>{'NODE_ENV': 'production'},
      );
      late Response last;
      for (var i = 0; i <= 120; i++) {
        last = await limited.send('GET', '/api/v1/habits');
      }
      expect(last.statusCode, 429);
      expect(last.headers['retry-after'], isNotNull);
      expect(await codeOf(last), 'RATE_LIMITED');
    });

    test('AI stops at the daily limit', () async {
      fake.seed('usage_counters', <Json>[
        <String, Object?>{
          'user_id': testUsers['jwt-ana']!.id,
          'day': '2026-07-15',
          'kind': 'ai',
          'count': 100,
        },
      ]);
      const body = <String, Object?>{'date': '2026-07-15'};
      final stopped = await server.send('POST', '/api/v1/energy-cycle/day-plan',
          body: body);
      expect(stopped.statusCode, 429);
      expect(await codeOf(stopped), 'AI_DAILY_LIMIT');
      final other = await server.send('POST', '/api/v1/energy-cycle/day-plan',
          as: 'jwt-ben', body: body);
      expect(other.statusCode, 200);
    });
  });

  group('headers', () {
    const production = <String, String>{
      'NODE_ENV': 'production',
      'ALLOWED_ORIGINS': 'https://app.example.test',
    };

    test('production sends the same security headers as apps/api', () async {
      final recorded = jsonDecode(
        File('test/fixtures/route_parity.json').readAsStringSync(),
      ) as Json;
      final response =
          await TestServer(fake, env: production).send('GET', '/api/health');
      final expected = recorded['productionHeaders']! as Json;
      expect(expected, contains('content-security-policy'));
      for (final MapEntry(:key, :value) in expected.entries) {
        expect(response.headers[key], value, reason: key);
      }
    });

    test('production answers only the listed origins', () async {
      final live = TestServer(fake, env: production);
      Future<Response> from(String origin, [String method = 'GET']) =>
          live.send(
            method,
            '/api/health',
            headers: <String, String>{'origin': origin},
          );
      final good = await from('https://app.example.test', 'OPTIONS');
      expect(good.statusCode, 204);
      expect(good.headers['access-control-allow-origin'],
          'https://app.example.test');
      final bad = await from('https://evil.example.test');
      expect(bad.statusCode, 403);
      expect(bad.headers['access-control-allow-origin'], isNull);
    });
  });

  group('health', () {
    test('stays up, and readiness follows the database', () async {
      expect(
          (await server.send('GET', '/api/health', as: null)).statusCode, 200);
      expect(
          (await server.send('GET', '/api/health/ready', as: null)).statusCode,
          200);
      fake.brokenTable = 'categories';
      final response = await server.send('GET', '/api/health/ready', as: null);
      expect(response.statusCode, 503);
      expect((await response.json())['status'], 'degraded');
    });

    test('says nothing secret', () async {
      for (final path in const <String>['/api/health', '/api/health/ready']) {
        final text =
            await (await server.send('GET', path, as: null)).readAsString();
        for (final secret in <String>[serviceKey, anonKey, 'ab' * 32]) {
          expect(text, isNot(contains(secret)));
        }
      }
    });
  });

  group('the web app', () {
    late Directory folder;
    setUp(() {
      folder = Directory.systemTemp.createTempSync('chestlist_web');
      File('${folder.path}/index.html').writeAsStringSync('<h1>App</h1>');
      Directory('${folder.path}/assets').createSync();
      File('${folder.path}/assets/app.js').writeAsStringSync('1');
      server =
          TestServer(fake, env: <String, String>{'STATIC_DIR': folder.path});
    });
    tearDown(() => folder.deleteSync(recursive: true));

    test('is served, with index.html for its own pages', () async {
      final page = await server.send('GET', '/planner/week', as: null);
      expect(page.statusCode, 200);
      expect(await page.readAsString(), '<h1>App</h1>');
      expect(page.headers['cache-control'], 'no-cache');
      final asset = await server.send('GET', '/assets/app.js', as: null);
      expect(
          asset.headers['content-type'], startsWith('application/javascript'));
      expect(asset.headers['cache-control'], contains('immutable'));
    });

    test('never answers for the API or leaves its folder', () async {
      expect((await server.send('GET', '/api/nope', as: null)).statusCode, 404);
      final outside = File('${folder.parent.path}/chestlist_outside.txt')
        ..writeAsStringSync('secret');
      addTearDown(outside.deleteSync);
      for (final path in const <String>[
        '/..%2Fchestlist_outside.txt',
        '/%2e%2e/chestlist_outside.txt',
        '/..%5Cchestlist_outside.txt',
      ]) {
        final text =
            await (await server.send('GET', path, as: null)).readAsString();
        expect(text, isNot(contains('secret')), reason: path);
      }
    });

    test('is off without STATIC_DIR', () async {
      expect(
          (await TestServer(fake).send('GET', '/', as: null)).statusCode, 404);
    });
  });

  group('private words', () {
    test('check-ins and cycle notes are encrypted before they are saved',
        () async {
      await server.send(
        'PUT',
        '/api/v1/checkins/day',
        body: const <String, Object?>{
          'part': 'night',
          'positive': 'Secret joy'
        },
      );
      await server.send(
        'PUT',
        '/api/v1/energy-cycle/cycle/settings',
        body: const <String, Object?>{
          'trackingEnabled': true,
          'consentAccepted': true
        },
      );
      await server.send(
        'POST',
        '/api/v1/energy-cycle/cycle/logs',
        body: const <String, Object?>{
          'periodStartDate': '2026-07-01',
          'notes': 'Cramps'
        },
      );
      expect(jsonEncode(fake.rows('daily_checkins')),
          isNot(contains('Secret joy')));
      expect(fake.rows('cycle_logs').length, 1);
      expect(jsonEncode(fake.rows('cycle_logs')), isNot(contains('Cramps')));
    });

    test('a health-sync token is saved only as a fingerprint', () async {
      final answer = await (await server.send(
        'POST',
        '/api/v1/energy-cycle/health-sync/token',
      ))
          .json();
      final token = (answer['data']! as Json).text('token');
      expect(token.length, greaterThan(30));
      expect(
          jsonEncode(fake.rows('health_sync_tokens')), isNot(contains(token)));
    });
  });

  test('two calendar syncs at once share one download and both finish',
      () async {
    final calendar = TestServer(
      fake,
      outside: (_) => http.Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR', 200),
    );
    await calendar.send(
      'PUT',
      '/api/v1/planner/google-calendar',
      body: const <String, Object?>{
        'url':
            'https://calendar.google.com/calendar/ical/a%40group.calendar.google.com/private-abc/basic.ics',
      },
    );
    calendar.outsideCalls.clear();
    final answers = await Future.wait(<Future<Response>>[
      for (var i = 0; i < 2; i++)
        calendar.send('POST', '/api/v1/planner/google-calendar/sync'),
    ]).timeout(const Duration(seconds: 5));
    expect(answers.map((a) => a.statusCode), everyElement(200));
    expect(calendar.outsideCalls.length, 1);
  });

  test('the helper routes and the API share one server', () async {
    final handler = serverHandler(
      api: server.handler,
      internal: (request) => Response.ok('helper'),
    );
    Future<String> body(String path) async =>
        (await handler(Request('GET', Uri.parse('http://localhost$path'))))
            .readAsString();
    expect(await body('/v1/analytics/year-summary'), 'helper');
    expect(await body('/health'), 'helper');
    expect(await body('/api/health'), contains('dart-aot'));
  });

  test('production refuses to start without its keys', () {
    expect(
      () => ServerConfig.fromEnvironment(
          const <String, String>{'NODE_ENV': 'production'}),
      throwsFormatException,
    );
  });
}
