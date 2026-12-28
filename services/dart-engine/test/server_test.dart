import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shelf/shelf.dart';
import 'package:test/test.dart';

import 'package:chestlist_dart_engine/src/app.dart';

void main() {
  const secret = 'test-ephemeral-secret-32-chars-ok';

  MockClient buildMockClient() {
    return MockClient((http.Request req) async {
      final host = req.url.host;
      if (host == 'openlibrary.org' && req.url.path == '/search.json') {
        return http.Response(
          jsonEncode(<String, Object?>{
            'docs': <Object?>[
              <String, Object?>{
                'key': '/works/OL900W',
                'title': 'Worthless',
                'author_name': <String>['Generic Author'],
                'first_publish_year': 2018,
                'cover_i': 999,
              },
            ],
          }),
          200,
        );
      }

      if (host == 'api.hardcover.app' && req.url.path == '/v1/graphql') {
        return http.Response(
          jsonEncode(<String, Object?>{
            'data': <String, Object?>{
              'search': <String, Object?>{
                'results': <String, Object?>{
                  'hits': <Object?>[
                    <String, Object?>{
                      'document': <String, Object?>{
                        'id': 42,
                        'title': 'Worthless',
                        'author_names': <String>['Jonaxx'],
                        'release_year': 2016,
                        'pages': 380,
                        'genres': <String>['Romance'],
                        'image': <String, Object?>{
                          'url': 'https://assets.hardcover.app/books/42.jpg',
                        },
                      },
                    },
                  ],
                },
              },
            },
          }),
          200,
        );
      }

      if (host == 'api.deezer.com') {
        return http.Response(
          jsonEncode(<String, Object?>{
            'data': <Object?>[
              <String, Object?>{
                'id': 10,
                'title': 'Multo',
                'duration': 240,
                'preview': 'https://cdns-preview.dzcdn.net/multo.mp3',
                'link': 'https://www.deezer.com/track/10',
                'artist': <String, Object?>{'name': 'Cup of Joe'},
                'album': <String, Object?>{'title': 'Silakbo'},
              },
            ],
          }),
          200,
        );
      }

      if (host == 'itunes.apple.com') {
        return http.Response(jsonEncode(<String, Object?>{'results': <Object?>[]}), 200);
      }

      if (host == 'lrclib.net') {
        return http.Response(
          jsonEncode(<String, Object?>{
            'syncedLyrics':
                '[00:08.00] Intro line here\n[00:32.00] Hindi na makalaya sa nakaraan\n[00:50.00] Verse line here\n[01:15.00] Hindi na makalaya sa nakaraan\n',
          }),
          200,
        );
      }

      if (host == 'intervals.icu' && req.url.path.endsWith('/wellness')) {
        return http.Response(
          jsonEncode(<Object?>[
            <String, Object?>{
              'id': '2026-12-28',
              'sleepSecs': 25200,
              'sleepScore': 84,
              'restingHR': 61,
              'steps': 7850,
            },
          ]),
          200,
        );
      }

      if (host == 'intervals.icu' && req.url.path.endsWith('/activities')) {
        return http.Response(
          jsonEncode(<Object?>[
            <String, Object?>{
              'id': 'act-1',
              'type': 'Walk',
              'start_date': '2026-12-28T06:00:00Z',
              'moving_time': 1800,
              'distance': 2400,
              'steps': 3100,
            },
          ]),
          200,
        );
      }

      if (host == 'www.googleapis.com' &&
          req.url.path.endsWith('/calendarList')) {
        return http.Response(
          jsonEncode(<String, Object?>{
            'items': <Object?>[
              <String, Object?>{
                'id': 'primary',
                'summary': 'Personal',
                'primary': true,
                'selected': true,
                'backgroundColor': '#9e6363',
              },
              <String, Object?>{
                'id': 'ph-holidays',
                'summary': 'Holidays in the Philippines',
                'primary': false,
                'selected': true,
                'backgroundColor': '#6d8c54',
              },
            ],
          }),
          200,
        );
      }

      if (host == 'www.googleapis.com' && req.url.path.contains('/events')) {
        if (req.url.path.contains('ph-holidays')) {
          return http.Response('Upstream error', 500);
        }
        return http.Response(
          jsonEncode(<String, Object?>{
            'items': <Object?>[
              <String, Object?>{
                'id': 'ev-1',
                'summary': 'New Year Launch',
                'start': <String, Object?>{'date': '2027-01-01'},
                'end': <String, Object?>{'date': '2027-01-02'},
              },
            ],
          }),
          200,
        );
      }

      return http.Response('Not Found', 404);
    });
  }

  late Handler handler;

  setUp(() {
    handler = createDartEngineHandler(
      internalSecret: secret,
      httpClient: buildMockClient(),
      hardcoverApiToken: 'hc-test-token',
      openLibraryMinGap: Duration.zero,
    );
  });

  test('GET /health returns 200 without internal token', () async {
    final res = await handler(Request('GET', Uri.parse('http://localhost/health')));
    expect(res.statusCode, equals(200));
    final body = jsonDecode(await res.readAsString()) as Map<String, dynamic>;
    expect((body['data'] as Map<String, dynamic>)['runtime'], equals('dart-aot'));
  });

  test('GET /v1/* rejects missing or invalid X-Internal-Token with 401', () async {
    final res = await handler(
      Request('GET', Uri.parse('http://localhost/v1/library/search?q=Worthless')),
    );
    expect(res.statusCode, equals(401));
  });

  test('GET /v1/library/search ranks Filipino Hardcover result first', () async {
    final res = await handler(
      Request(
        'GET',
        Uri.parse('http://localhost/v1/library/search?q=Worthless'),
        headers: const <String, String>{'x-internal-token': secret},
      ),
    );
    expect(res.statusCode, equals(200));
    final body = jsonDecode(await res.readAsString()) as Map<String, dynamic>;
    final results = (body['data'] as Map<String, dynamic>)['results'] as List<dynamic>;
    expect(results, hasLength(2));
    expect((results.first as Map<String, dynamic>)['author'], equals('Jonaxx'));
  });

  test('GET /v1/music/search & /v1/music/lyrics detect chorus timestamp', () async {
    final searchRes = await handler(
      Request(
        'GET',
        Uri.parse('http://localhost/v1/music/search?q=Multo'),
        headers: const <String, String>{'x-internal-token': secret},
      ),
    );
    expect(searchRes.statusCode, equals(200));

    final lyricsRes = await handler(
      Request(
        'GET',
        Uri.parse('http://localhost/v1/music/lyrics?title=Multo&artist=Cup%20of%20Joe'),
        headers: const <String, String>{'x-internal-token': secret},
      ),
    );
    expect(lyricsRes.statusCode, equals(200));
    final body = jsonDecode(await lyricsRes.readAsString()) as Map<String, dynamic>;
    expect((body['data'] as Map<String, dynamic>)['chorusStartMs'], equals(32000));
  });

  test('POST /v1/integrations/intervals/sync merges telemetry safely', () async {
    final res = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/integrations/intervals/sync'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{
          'apiKey': 'dummy',
          'oldestDate': '2026-12-20',
          'newestDate': '2026-12-28',
        }),
      ),
    );
    expect(res.statusCode, equals(200));
    final data = (jsonDecode(await res.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect(data['daysUpdated'], equals(1));
    expect(data['workoutsAdded'], equals(1));
  });

  test('POST /v1/integrations/calendar/fetch keeps working when 1 calendar fails', () async {
    final res = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/integrations/calendar/fetch'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{
          'accessToken': 'dummy-token',
          'timeMin': '2026-12-01T00:00:00Z',
          'timeMax': '2027-02-01T00:00:00Z',
        }),
      ),
    );
    expect(res.statusCode, equals(200));
    final data = (jsonDecode(await res.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect(data['eventCount'], equals(1));
    expect(data['failedCalendarCount'], equals(1));
  });

  test('POST /v1/analytics/year-summary returns integer-centavo totals', () async {
    final res = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/analytics/year-summary'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{
          'year': 2026,
          'totalSpentCentavos': 245050,
          'totalSavedCentavos': 900000,
          'days': <Object?>[
            <String, Object?>{
              'date': '2026-12-28',
              'checkedIn': true,
              'checkinWater': 8,
              'hydrationCups': 6,
              'steps': 8100,
              'tasksDone': 5,
              'habitTicks': 4,
              'moods': <String>['Happy'],
            },
          ],
          'monthlyGoals': <Object?>[
            <String, Object?>{'month': 12, 'achieved': true},
          ],
        }),
      ),
    );
    expect(res.statusCode, equals(200));
    final data = (jsonDecode(await res.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect(data['totalSpentFormatted'], equals('₱2,450.50'));
    expect(data['totalSavedFormatted'], equals('₱9,000'));
    expect(data['totalWaterGlasses'], equals(8));
  });

  test('POST /v1/finance/pacing & /v1/finance/categorize return centavo pacing and PH category', () async {
    final pacingRes = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/finance/pacing'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{
          'allowanceCentavos': 500000,
          'spentCentavos': 265000,
          'daysLeft': 5,
          'categoryCaps': <Object?>[
            <String, Object?>{
              'name': 'Food',
              'limitCentavos': 120000,
              'spentCentavos': 120000,
            },
          ],
        }),
      ),
    );
    expect(pacingRes.statusCode, equals(200));
    final pacing = (jsonDecode(await pacingRes.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect(pacing['remainingFormatted'], equals('₱2,350'));
    expect(pacing['safeDailyFormatted'], equals('₱470'));
    expect((pacing['alerts'] as List<dynamic>), hasLength(1));

    final catRes = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/finance/categorize'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{'description': 'Jollibee chickenjoy dinner'}),
      ),
    );
    expect(catRes.statusCode, equals(200));
    final cat = (jsonDecode(await catRes.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect(cat['category'], equals('Food'));
  });

  test('POST /v1/finance/debt-plan & /v1/wellness/rhythm compute debt strategy and cycle rhythm', () async {
    final debtRes = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/finance/debt-plan'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{
          'monthlyBudgetCentavos': 300000,
          'debts': <Object?>[
            <String, Object?>{
              'id': 'a',
              'name': 'GCash PayLater',
              'balanceCentavos': 500000,
              'aprPercent': 24,
              'minPaymentCentavos': 100000,
            },
          ],
        }),
      ),
    );
    expect(debtRes.statusCode, equals(200));
    final debt = (jsonDecode(await debtRes.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect((debt['avalanche'] as Map<String, dynamic>)['monthsToDebtFree'], equals(2));

    final rhythmRes = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/v1/wellness/rhythm'),
        headers: const <String, String>{
          'x-internal-token': secret,
          'content-type': 'application/json',
        },
        body: jsonEncode(<String, Object?>{
          'daysSinceLastPeriodStart': 14,
          'energyLevel': 5,
          'sleepHours': 7.5,
        }),
      ),
    );
    expect(rhythmRes.statusCode, equals(200));
    final rhythm = (jsonDecode(await rhythmRes.readAsString()) as Map<String, dynamic>)['data']
        as Map<String, dynamic>;
    expect(rhythm['phase'], equals('Ovulatory'));
    expect(rhythm['discreteLabel'], equals('Peak rhythm'));
  });
}
