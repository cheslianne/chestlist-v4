import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;
import 'package:test/test.dart';

import 'support/fake_supabase.dart';
import 'support/test_server.dart';

/// Replays what tool/record_route_parity.mjs recorded from apps/api and
/// expects the same status and the same JSON from the Dart server.
void main() {
  final recorded = jsonDecode(
    File('test/fixtures/route_parity.json').readAsStringSync(),
  ) as Json;
  final env = (recorded['env']! as Json).cast<String, String>();
  final fake = FakeSupabase('../..');

  test('every address of apps/api exists here', () async {
    final server = TestServer(fake..reset(), env: env);
    final missing = <String>[];
    for (final route in recorded.texts('routes')) {
      final [method, path] = route.split(' ');
      final response = await server.send(
        method,
        path.replaceAll(RegExp(r':\w+(\{[^}]*\})?'), '2026'),
        body: method == 'GET' ? null : const <String, Object?>{},
      );
      final text = await response.readAsString();
      if (response.statusCode == 404 &&
          text.contains('This address does not exist.')) {
        missing.add(route);
      }
    }
    // The generated API reference stays with apps/api (ADR-094).
    expect(missing, <String>['GET /api/docs', 'GET /api/openapi.json']);
  });

  for (final scenario in recorded.rows('scenarios')) {
    test(scenario.text('name'), () async {
      resetFake(fake, scenario);
      final upstream = scenario.rows('upstream');
      final server = TestServer(
        fake,
        env: <String, String>{
          ...env,
          ...?(scenario['env'] as Json?)?.cast<String, String>(),
        },
        clock: DateTime.parse(scenario.text('now')),
        outside: (request) {
          final answer = upstream
              .where((u) => '${request.url}'.contains(u.text('match')))
              .firstOrNull;
          if (answer == null) throw http.ClientException('No answer prepared');
          return http.Response(
            answer.textOrNull('text') ?? jsonEncode(answer['body']),
            answer.numOrNull('status')?.toInt() ?? 200,
            headers: const <String, String>{'content-type': 'application/json'},
          );
        },
      );
      final theirVars = <String, Object?>{...scenario['vars']! as Json};
      final ourVars = <String, Object?>{...theirVars};
      final theirs = _Names();
      final ours = _Names();
      final differences = <String>[];
      final cookies = <String, String>{};

      for (final step in scenario.rows('steps')) {
        server.clock = server.clock!.add(
          Duration(minutes: step.numOrNull('wait')?.toInt() ?? 0),
        );
        final response = await server.send(
          step.text('method'),
          _fill(step.text('url'), ourVars),
          as: null,
          headers: <String, String>{
            for (final MapEntry(:key, :value)
                in (step['headers']! as Json).entries)
              key: _fill('$value', ourVars),
            if (cookies.isNotEmpty && step['cookies'] != false)
              'cookie': <String>[
                for (final MapEntry(:key, :value) in cookies.entries)
                  '$key=$value',
              ].join('; '),
          },
          body: switch (step['body']) {
            final String body => _fill(body, ourVars),
            _ => null,
          },
        );
        final text = await response.readAsString();
        Object? answer = text;
        try {
          answer = jsonDecode(text);
        } on FormatException {
          // Compared as text.
        }
        for (final MapEntry(:key, :value)
            in (step['save'] as Json? ?? const <String, Object?>{}).entries) {
          theirVars[key] = _read(step['answer'], '$value');
          ourVars[key] = _read(answer, '$value');
        }
        if (step['saveLocation'] case final String name) {
          theirVars[name] = step['location'];
          ourVars[name] = response.headers['location'];
        }
        final cookie = response.headers['set-cookie'];
        if (cookie != null) {
          final pair = cookie.split(';').first.split('=');
          pair[1].isEmpty
              ? cookies.remove(pair[0])
              : cookies[pair[0]] = pair[1];
        }
        final wanted = <String, Object?>{
          'status': step['status'],
          'answer': theirs.plain(step['answer']),
          'location': _steady(step['location']),
          'cookie': _cookieRules(step.textOrNull('setCookie')),
        };
        final got = <String, Object?>{
          'status': response.statusCode,
          'answer': ours.plain(answer),
          'location': _steady(response.headers['location']),
          'cookie': _cookieRules(
            cookie?.replaceFirstMapped(
              RegExp('=([^;]*)'),
              (m) => '=${m[1]!.length}',
            ),
          ),
        };
        if (step['answerHeaders'] case final Json headers) {
          wanted['headers'] = headers;
          got['headers'] = <String, Object?>{
            for (final name in headers.keys) name: response.headers[name],
          };
        }
        final found = <String>[];
        _compare(wanted, got, '', found);
        if (found.isNotEmpty) {
          differences.add(
              '${step['method']} ${step['url']}\n    ${found.join('\n    ')}');
        }
      }
      expect(differences, isEmpty, reason: differences.join('\n'));
    });
  }
}

/// Text without what is random by design: the sign-in state and the key and
/// nonce that go with it.
Object? _steady(Object? value) => value is String
    ? value
        .replaceAll(RegExp('state=[^&]*'), 'state=random')
        .replaceAll(
          RegExp('code_challenge=[^&]{43}(?=&|\$)'),
          'code_challenge=random',
        )
        .replaceAll(RegExp('nonce="[^"]{20,}"'), 'nonce="random"')
    : value;

/// What a cookie allows, in any order. For one that is being removed only its
/// name, path and age matter.
List<String>? _cookieRules(String? cookie) {
  if (cookie == null) return null;
  final rules = cookie.toLowerCase().split(';').map((p) => p.trim()).toList()
    ..sort();
  if (rules.contains('max-age=0')) {
    rules.removeWhere((r) => r == 'httponly' || r.startsWith('samesite'));
  }
  return rules;
}

String _fill(String text, Map<String, Object?> vars) => text.replaceAllMapped(
      RegExp(r'\{\{(\w+)(?:\|(\w+))?\}\}'),
      (m) => m[2] == null
          ? '${vars[m[1]]}'
          : Uri.encodeComponent(
              Uri.parse('${vars[m[1]]}').queryParameters[m[2]] ?? ''),
    );

Object? _read(Object? value, String path) => path.split('.').fold<Object?>(
      value,
      (at, key) => switch (at) {
        final Map<Object?, Object?> map => map[key],
        final List<Object?> list => list[int.parse(key)],
        _ => null,
      },
    );

/// Gives ids names in order of appearance and hides what is random by design.
class _Names {
  final Map<String, String> _seen = <String, String>{};
  static final RegExp _id =
      RegExp(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}');
  static const Set<String> _random = <String>{
    'token',
    'tokenPrefix',
    'publicKey'
  };

  /// apps/api leaves the order of entries with the same date and time to the
  /// database; the Dart server always shows the newest first.
  static List<Object?> _settled(List<Object?> entries) => stableSorted(
        entries,
        (a, b) {
          String order(Object? entry) => <String>[
                for (final key in const <String>[
                  'date',
                  'time',
                  'description',
                  'type'
                ])
                  '${(entry! as Json)[key]}',
              ].join(' ');
          return order(b).compareTo(order(a));
        },
      );

  Object? plain(Object? value, [String key = '']) => switch (value) {
        final Map<Object?, Object?> map => <String, Object?>{
            for (final name in map.keys.cast<String>().toList()..sort())
              name: plain(map[name], name),
          },
        final List<Object?> list => <Object?>[
            for (final item in key == 'transactions' ? _settled(list) : list)
              plain(item, key),
          ],
        final String text when _random.contains(key) => 'random ${text.length}',
        final String text when key == 'authUrl' => _steady(text),
        final String text => '${_steady(text)}'.replaceAllMapped(
            _id,
            (m) => _seen.putIfAbsent(m[0]!, () => 'id-${_seen.length + 1}'),
          ),
        _ => value,
      };
}

void _compare(Object? wanted, Object? got, String at, List<String> found) {
  if (wanted is Map && got is Map) {
    for (final key in <Object?>{...wanted.keys, ...got.keys}) {
      if (wanted.containsKey(key) != got.containsKey(key)) {
        found.add(
            '$at.$key ${got.containsKey(key) ? 'is extra' : 'is missing'}');
      } else {
        _compare(wanted[key], got[key], '$at.$key', found);
      }
    }
  } else if (wanted is List && got is List && wanted.length == got.length) {
    for (var i = 0; i < wanted.length; i++) {
      _compare(wanted[i], got[i], '$at[$i]', found);
    }
  } else if (wanted is List && got is List || wanted != got) {
    String short(Object? value) => takeChars(jsonEncode(value), 300);
    found.add('$at: expected ${short(wanted)}, got ${short(got)}');
  }
}
