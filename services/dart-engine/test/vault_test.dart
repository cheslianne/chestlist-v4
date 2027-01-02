import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:chestlist_dart_engine/src/security/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf.dart';
import 'package:test/test.dart';

import 'support/fake_supabase.dart';
import 'support/test_server.dart';

const String _notes = '/api/v1/notes';
const String _secret = 'Umiyak ako kanina sa LRT';
const Json _entry = <String, Object?>{
  'title': 'Lihim na araw',
  'date': '2026-07-15',
  'content': _secret,
  'mood': 'Sad',
};

/// What must hold for the diary, the export, the AI and the Spotify sign-in,
/// beyond giving the same answers as apps/api.
void main() {
  final fake = FakeSupabase('../..');
  late TestServer server;
  final ana = testUsers['jwt-ana']!.id;
  final ben = testUsers['jwt-ben']!.id;

  setUp(() {
    fake
      ..reset()
      ..now = DateTime.utc(2026, 7, 15, 4);
    server = TestServer(fake);
  });

  String cookieOf(Response response) =>
      response.headers['set-cookie']!.split(';').first;

  Future<String> setPin([String pin = '1234']) async => cookieOf(
        await server.send('POST', '$_notes/pin/set',
            body: <String, Object?>{'pin': pin}),
      );

  Future<Response> save(String cookie,
          [Json more = const <String, Object?>{}]) =>
      server.send('POST', '$_notes/entries',
          headers: <String, String>{'cookie': cookie},
          body: <String, Object?>{..._entry, ...more});

  Future<String> codeOf(Response response) async =>
      ((await response.json())['error']! as Json).text('code');

  group('diary', () {
    test('words are encrypted at rest and no key is saved', () async {
      final cookie = await setPin();
      final saved = await save(cookie, const <String, Object?>{
        'location': 'Bahay',
        'aiSummary': 'Malungkot',
        'aiThemes': <String>['lungkot'],
      });
      expect(saved.statusCode, 200);
      final row = fake.rows('diary_entries').single;
      expect(row['content'], isEmpty);
      for (final column in <String>[
        'title',
        'body_ciphertext',
        'location',
        'ai_summary',
      ]) {
        expect(isEncrypted(row[column]), isTrue, reason: column);
      }
      expect(row['user_id'], ana);
      expect(decryptText(row.text('body_ciphertext'), 'ab' * 32), _secret);
      expect(row.texts('ai_themes'), everyElement(predicate(isEncrypted)));
      // The database holds only fingerprints of the PIN and the cookie.
      final kept = jsonEncode(<Object?>[
        fake.rows('notes_security'),
        fake.rows('notes_unlock_sessions'),
      ]);
      expect(kept, isNot(contains(cookie.split('=').last)));
      expect(kept, contains('scrypt:v1:'));
      expect(kept, isNot(contains('"1234"')));
    });

    test('a locked diary says so and is never shown as empty', () async {
      await save(await setPin());
      for (final (method, path, body) in <(String, String, Object?)>[
        ('GET', '$_notes/entries', null),
        ('POST', '$_notes/entries', _entry),
        (
          'DELETE',
          '$_notes/entries/${fake.rows('diary_entries').single['id']}',
          null
        ),
      ]) {
        final response = await server.send(method, path, body: body);
        expect(response.statusCode, 423, reason: method);
        final text = await response.readAsString();
        expect(text, contains('NOTES_LOCKED'));
        expect(text, isNot(contains('entries')));
      }
      expect(fake.rows('diary_entries').length, 1);
    });

    test('a database failure is an error, not an empty diary', () async {
      final cookie = await setPin();
      await save(cookie);
      fake.brokenTable = 'diary_entries';
      final response = await server.send('GET', '$_notes/entries',
          headers: <String, String>{'cookie': cookie});
      expect(response.statusCode, greaterThanOrEqualTo(500));
      expect((await response.json())['data'], isNull);
    });

    test("one person's cookie does not open another's diary", () async {
      final cookie = await setPin();
      await save(cookie);
      await server.send('POST', '$_notes/pin/set',
          as: 'jwt-ben', body: const <String, Object?>{'pin': '5555'});
      final response = await server.send('GET', '$_notes/entries',
          as: 'jwt-ben', headers: <String, String>{'cookie': cookie});
      expect(response.statusCode, 423);
    });

    test("another person's entry cannot be overwritten or deleted", () async {
      final cookie = await setPin();
      const id = '20000000-0000-4000-8000-000000000002';
      fake.seed('diary_entries', <Json>[
        <String, Object?>{
          'id': id,
          'user_id': ben,
          'date': '2026-07-01',
          'content': '',
          'body_ciphertext': encryptText('Kay Ben ito', 'ab' * 32),
          'created_at': 1,
          'updated_at': 1,
        },
      ]);
      final before = jsonEncode(fake.rows('diary_entries'));
      final taken = await save(cookie, const <String, Object?>{'id': id});
      expect(taken.statusCode, greaterThanOrEqualTo(400));
      await server.send('DELETE', '$_notes/entries/$id',
          headers: <String, String>{'cookie': cookie});
      expect(jsonEncode(fake.rows('diary_entries')), before);
    });

    test('guesses sent at the same moment are still counted one by one',
        () async {
      await setPin();
      final answers = await Future.wait(<Future<Response>>[
        for (var i = 0; i < 8; i += 1)
          server.send('POST', '$_notes/unlock',
              body: <String, Object?>{'pin': '000$i'}),
      ]);
      expect(answers.where((a) => a.statusCode == 401).length, 4);
      expect(answers.where((a) => a.statusCode != 401).map((a) => a.statusCode),
          everyElement(anyOf(423, 429)));
      // The right PIN does not work either while it is locked.
      final right = await server.send('POST', '$_notes/unlock',
          body: const <String, Object?>{'pin': '1234'});
      expect(right.headers['set-cookie'], isNull);
      expect(fake.rows('notes_security').single['lockout_level'], 1);
    });

    test('locking and a new PIN end every open session', () async {
      final first = await setPin();
      final changed = await server.send('POST', '$_notes/pin/set',
          headers: <String, String>{'cookie': first},
          body: const <String, Object?>{'pin': '9876'});
      final second = cookieOf(changed);
      Future<int> read(String cookie) async =>
          (await server.send('GET', '$_notes/entries',
                  headers: <String, String>{'cookie': cookie}))
              .statusCode;
      expect(await read(first), 423);
      expect(await read(second), 200);
      await server.send('POST', '$_notes/lock',
          headers: <String, String>{'cookie': second});
      expect(await read(second), 423);
    });

    test('the cookie is HttpOnly and SameSite=Lax, and Secure in production',
        () async {
      for (final live in <bool>[false, true]) {
        fake.reset();
        final response = await TestServer(fake, env: <String, String>{
          if (live) ...<String, String>{
            'NODE_ENV': 'production',
            'APP_URL': 'https://app.example.test',
          },
        }).send('POST', '$_notes/pin/set',
            body: const <String, Object?>{'pin': '1234'});
        final cookie = response.headers['set-cookie']!.toLowerCase();
        expect(cookie, contains('httponly'));
        expect(cookie, contains('samesite=lax'));
        expect(cookie, contains('path=/'));
        expect(cookie, isNot(contains('domain=')));
        expect(cookie.contains('; secure'), live);
      }
    });

    test('no other address gives away its words, mood or encrypted text',
        () async {
      final cookie = await setPin();
      await save(cookie, const <String, Object?>{
        'mood': 'Yearning',
        'aiSummary': 'Buod ng lihim',
        'aiThemes': <String>['lihim-tema'],
      });
      final row = fake.rows('diary_entries').single;
      // A word no song or check-in has.
      row['mood'] = 'Mood-marker';
      final recorded = jsonDecode(
        File('test/fixtures/route_parity.json').readAsStringSync(),
      ) as Json;
      final pages = <String>{
        for (final scenario in recorded.rows('scenarios'))
          for (final step in scenario.rows('steps'))
            if (step['method'] == 'GET' && !step.text('url').contains('{{'))
              step.text('url'),
      }..remove('$_notes/entries');
      expect(pages, contains('/api/v1/export'));
      expect(pages.length, greaterThan(40));
      for (final page in pages) {
        // Even with the diary open.
        final response = await server
            .send('GET', page, headers: <String, String>{'cookie': cookie});
        final text = await response.readAsString();
        for (final secret in <String>[
          _secret,
          'Lihim na araw',
          'Mood-marker',
          'Buod ng lihim',
          'lihim-tema',
          'diary_entries',
          row.text('body_ciphertext'),
        ]) {
          expect(text, isNot(contains(secret)), reason: page);
        }
      }
    });
  });

  group('export', () {
    const tables = <String>[
      'daily_checkins',
      'daily_movement',
      'fitness_activities',
      'fitness_settings',
      'future_letters',
      'cycle_logs',
      'cycle_settings',
      'achievements',
      'cravings',
      'reminder_settings',
    ];

    test('fails as a whole when any one table cannot be read', () async {
      for (final table in tables) {
        fake.brokenTable = table;
        final response = await server.send('GET', '/api/v1/export');
        expect(response.statusCode, 500, reason: table);
        expect((await response.json())['data'], isNull, reason: table);
      }
    });

    test('changes nothing and does not touch the diary', () async {
      fake.seen.clear();
      await server.send('GET', '/api/v1/export');
      final calls = fake.seen.where((r) => r.path.startsWith('/rest/'));
      expect(calls.map((r) => r.method).toSet(), <String>{'GET'});
      expect(calls.map((r) => r.path.split('/').last).toSet(), tables.toSet());
    });

    test('a sealed letter keeps its words until it opens', () async {
      await server.send('PUT', '/api/v1/letters/2026',
          body: const <String, Object?>{'body': 'Huwag muna basahin'});
      final sealed =
          await (await server.send('GET', '/api/v1/export')).readAsString();
      expect(sealed, contains('2026-12-01'));
      expect(sealed, isNot(contains('Huwag muna basahin')));
      fake.now = DateTime.utc(2026, 12, 1, 4);
      final open =
          await (await server.send('GET', '/api/v1/export')).readAsString();
      expect(open, contains('Huwag muna basahin'));
    });
  });

  group('AI', () {
    http.Response chat(Object? answer) => http.Response(
          jsonEncode(<String, Object?>{
            'choices': <Object?>[
              <String, Object?>{
                'message': <String, Object?>{'content': jsonEncode(answer)},
              },
            ],
          }),
          200,
        );

    TestServer withProviders(http.Response Function(http.Request) outside) =>
        TestServer(fake, outside: outside, env: const <String, String>{
          'GROQ_API_KEY': 'groq-key',
          'GEMINI_API_KEY': 'gemini-key',
          'FALLBACK_LLM_BASE_URL': 'https://backup.test/v1',
          'FALLBACK_LLM_API_KEY': 'backup-key',
          'FALLBACK_LLM_MODELS': 'small',
        });

    test('diary words go to Groq first, then Gemini, and never to the backup',
        () async {
      final ai = withProviders((_) => http.Response('{}', 500));
      await ai.send('POST', '/api/v1/ai/analyze-note',
          body: const <String, Object?>{'content': _secret});
      expect(ai.outsideCalls.first.url.host, 'api.groq.com');
      expect(ai.outsideCalls.map((r) => r.url.host).toSet(), <String>{
        'api.groq.com',
        'generativelanguage.googleapis.com',
      });

      ai.outsideCalls.clear();
      await ai.send('POST', '/api/v1/ai/recommend-songs',
          body: const <String, Object?>{'content': _secret, 'mood': 'Sad'});
      expect(ai.outsideCalls.first.url.host, 'api.groq.com');
      final backup =
          ai.outsideCalls.where((r) => r.url.host == 'backup.test').toList();
      expect(backup, isNotEmpty);
      for (final call in backup) {
        expect(call.body, isNot(contains(_secret)));
      }
    });

    test('a diary entry is read by one provider when Groq answers', () async {
      final ai = withProviders(
          (_) => chat(const <String, Object?>{'mood': 'Sad', 'energy': 'low'}));
      final answer = await (await ai.send('POST', '/api/v1/ai/analyze-note',
              body: const <String, Object?>{'content': _secret}))
          .json();
      expect(answer['mood'], 'Sad');
      expect(ai.outsideCalls.single.url.host, 'api.groq.com');
    });

    test('keys travel in headers, never in the address', () async {
      final ai = withProviders((_) => http.Response('{}', 500));
      await ai.send('POST', '/api/v1/ai/analyze-note',
          body: const <String, Object?>{'content': 'x'});
      for (final call in ai.outsideCalls) {
        expect('${call.url}', isNot(matches(RegExp('groq-key|gemini-key'))));
      }
    });

    test('every AI address counts toward the daily limit, lookups do not',
        () async {
      fake.seed('usage_counters', <Json>[
        <String, Object?>{
          'user_id': ana,
          'day': '2026-07-15',
          'kind': 'ai',
          'count': 100,
        },
      ]);
      for (final prefix in <String>['/api/v1/ai', '/api']) {
        for (final path in <String>[
          'analyze-note',
          'categorize-expense',
          'recommend-songs',
        ]) {
          final response = await server.send('POST', '$prefix/$path',
              body: const <String, Object?>{'content': 'x'});
          expect(response.statusCode, 429, reason: '$prefix/$path');
          expect(await codeOf(response), 'AI_DAILY_LIMIT');
        }
      }
      final lookup = await server.send('GET', '/api/v1/ai/search-songs?q=a');
      expect(lookup.statusCode, 200);
    });

    test('song picks are remembered for one person only', () async {
      var asked = 0;
      final ai = TestServer(
        fake,
        env: const <String, String>{
          'NODE_ENV': 'development',
          'GROQ_API_KEY': 'groq-key',
        },
        outside: (request) {
          if (request.url.host == 'api.groq.com') asked += 1;
          return request.url.host == 'api.groq.com'
              ? chat(const <String, Object?>{'songs': <Object?>[]})
              : http.Response('{}', 500);
        },
      );
      const body = <String, Object?>{'content': _secret, 'mood': 'Sad'};
      for (final person in <String>['jwt-ana', 'jwt-ana', 'jwt-ben']) {
        await ai.send('POST', '/api/v1/ai/recommend-songs',
            as: person, body: body);
      }
      expect(asked, 2);
    });
  });

  group('Spotify sign-in', () {
    const client = '0123456789abcdef0123456789abcdef';
    const origin = 'https://app.example.test';
    const live = <String, String>{
      'NODE_ENV': 'production',
      'APP_URL': origin,
      'ALLOWED_ORIGINS': origin,
      'VITE_SPOTIFY_CLIENT_ID': client,
    };
    late TestServer site;
    late DateTime now;

    setUp(() {
      now = DateTime.utc(2026, 7, 15, 4);
      site = TestServer(
        fake,
        env: live,
        clock: now,
        outside: (request) => http.Response(
          jsonEncode(request.url.path == '/api/token'
              ? const <String, Object?>{
                  'access_token': 'sp-access',
                  'refresh_token': 'sp-refresh',
                  'expires_in': 3600,
                }
              : const <String, Object?>{'display_name': 'Ana'}),
          200,
        ),
      );
    });

    Future<Response> open(String path, [String? cookie]) =>
        site.send('GET', path, as: null, headers: <String, String>{
          if (cookie != null) 'cookie': cookie,
        });
    Future<({String cookie, Uri to})> start() async {
      final response =
          await open('/api/spotify/start?handoffId=handoff-abc-123');
      expect(response.statusCode, 302);
      return (
        cookie: cookieOf(response),
        to: Uri.parse(response.headers['location']!),
      );
    }

    String back(Uri to) =>
        '/spotify-callback?code=abc&state=${to.queryParameters['state']}';
    const result = '/api/spotify/result?handoffId=handoff-abc-123';

    test('uses PKCE and a Secure, HttpOnly cookie', () async {
      final response = await open('/api/spotify/start');
      final cookie = response.headers['set-cookie']!.toLowerCase();
      expect(cookie, allOf(contains('httponly'), contains('; secure')));
      expect(cookie, contains('samesite=lax'));
      final asked = Uri.parse(response.headers['location']!).queryParameters;
      expect(asked['code_challenge_method'], 'S256');
      expect(asked['redirect_uri'], '$origin/spotify-callback');
      expect(asked, isNot(contains('client_secret')));
    });

    test('production returns only to its own addresses', () async {
      for (final to in <String>[
        'https://evil.test',
        'http://localhost:3000',
        '$origin.evil.test',
        'javascript:alert(1)',
      ]) {
        final response = await open(
            '/api/spotify/start?returnOrigin=${Uri.encodeComponent(to)}');
        expect(response.statusCode, 400, reason: to);
      }
    });

    test('only the browser that started may finish, once', () async {
      final (:cookie, :to) = await start();
      final other = (await start()).cookie;
      for (final stranger in <String?>[null, other]) {
        await open(back(to), stranger);
      }
      expect(site.outsideCalls, isEmpty);
      final page = await open(back(to), cookie);
      expect(page.statusCode, 200);
      expect(page.headers['cache-control'], 'no-store');
      expect(await page.readAsString(), contains('sp-access'));
      final sent = Uri.splitQueryString(site.outsideCalls.first.body);
      expect(sent['code_verifier']!.length, greaterThanOrEqualTo(43));
      site.outsideCalls.clear();
      await open(back(to), cookie);
      expect(site.outsideCalls, isEmpty);
    });

    test('the result is read once, by that browser, within five minutes',
        () async {
      var (:cookie, :to) = await start();
      await open(back(to), cookie);
      expect((await (await open(result)).json())['ready'], isFalse);
      expect((await (await open(result, cookie)).json())['ready'], isTrue);
      expect((await (await open(result, cookie)).json())['ready'], isFalse);

      (:cookie, :to) = await start();
      await open(back(to), cookie);
      site.clock = now.add(const Duration(minutes: 5));
      expect((await (await open(result, cookie)).json())['ready'], isFalse);
    });

    test('a sign-in left for ten minutes no longer works', () async {
      final (:cookie, :to) = await start();
      site.clock = now.add(const Duration(minutes: 10));
      await open(back(to), cookie);
      expect(site.outsideCalls, isEmpty);
    });
  });
}
