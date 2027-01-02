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

  for (final scenario in recorded.rows('scenarios')) {
    test(scenario.text('name'), () async {
      resetFake(fake, scenario);
      final upstream = scenario.rows('upstream');
      final server = TestServer(
        fake,
        env: env,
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

      for (final step in scenario.rows('steps')) {
        final response = await server.send(
          step.text('method'),
          _fill(step.text('url'), ourVars),
          as: null,
          headers: <String, String>{
            for (final MapEntry(:key, :value)
                in (step['headers']! as Json).entries)
              key: _fill('$value', ourVars),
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
        final wanted = <String, Object?>{
          'status': step['status'],
          'answer': theirs.plain(step['answer']),
          'location': step['location'],
        };
        final got = <String, Object?>{
          'status': response.statusCode,
          'answer': ours.plain(answer),
          'location': response.headers['location'],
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
        final String text when key == 'authUrl' =>
          text.replaceAll(RegExp('state=[^&]*'), 'state=random'),
        final String text => text.replaceAllMapped(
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
