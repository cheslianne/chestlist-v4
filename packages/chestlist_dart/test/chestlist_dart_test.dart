import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:test/test.dart';

void main() {
  group('Book search & Filipino-first ranking (ADR-065, ADR-066)', () {
    test('ranks Filipino match ahead of generic match and merges duplicates', () {
      final ranked = mergeAndRankBooks(
        query: 'Worthless',
        openLibrary: const <BookSearchResult>[
          BookSearchResult(
            key: '/works/OL1W',
            title: 'Worthless',
            author: 'Foreign Author',
            workKey: '/works/OL1W',
            coverId: 101,
          ),
          BookSearchResult(
            key: '/works/OL2W',
            title: 'Worthless',
            author: 'Jonaxx',
            workKey: '/works/OL2W',
            genres: <String>['Romance'],
            isFilipino: true,
          ),
        ],
        hardcover: const <BookSearchResult>[
          BookSearchResult(
            key: 'hc:55',
            title: 'Worthless',
            author: 'Jonaxx',
            hardcoverId: 55,
            coverUrl: 'https://assets.hardcover.app/books/55.jpg',
            genres: <String>['Filipiniana'],
            isFilipino: true,
            source: 'hardcover',
          ),
        ],
      );

      expect(ranked, hasLength(2));
      expect(ranked.first.author, equals('Jonaxx'));
      expect(ranked.first.source, equals('merged'));
      expect(ranked.first.hardcoverId, equals(55));
      expect(ranked.first.workKey, equals('/works/OL2W'));
      expect(ranked.first.genres, containsAll(<String>['Romance', 'Filipiniana']));
    });

    test('rejects untrusted cover URLs and invalid Open Library work keys', () {
      expect(
        sanitizeHardcoverCoverUrl('https://assets.hardcover.app/cover.webp'),
        isNotNull,
      );
      expect(
        sanitizeHardcoverCoverUrl('https://evil.example.com/cover.webp'),
        isNull,
      );
      expect(isValidOpenLibraryWorkKey('/works/OL12345W'), isTrue);
      expect(isValidOpenLibraryWorkKey('/works/../../etc/passwd'), isFalse);
    });
  });

  group('Music LRC chorus detection & artist cap (ADR-026)', () {
    test('detects repeated chorus timestamp after intro', () {
      const lrc = '''
[00:05.00] Soft intro guitar playing tonight
[00:28.50] Hold on to every calm morning light
[00:45.00] Walking slowly through Manila rain
[01:12.00] Hold on to every calm morning light
''';
      final lines = parseLrcLyrics(lrc);
      expect(lines, hasLength(4));
      expect(detectChorusStartMs(lines), equals(28500));
    });

    test('caps tracks at 2 per artist while deduplicating titles', () {
      final list = deduplicateAndCapTracks(const <SongTrack>[
        SongTrack(id: '1', title: 'A', artist: 'Ben&Ben', provider: 'deezer'),
        SongTrack(id: '2', title: 'A', artist: 'Ben&Ben', provider: 'itunes'),
        SongTrack(id: '3', title: 'B', artist: 'Ben&Ben', provider: 'deezer'),
        SongTrack(id: '4', title: 'C', artist: 'Ben&Ben', provider: 'deezer'),
        SongTrack(id: '5', title: 'D', artist: 'Cup of Joe', provider: 'deezer'),
      ]);
      expect(list.map((t) => t.title), equals(<String>['A', 'B', 'D']));
    });
  });

  group('Watch day merge rules (ADR-069)', () {
    test('preserves manual sleep and only increases steps', () {
      final result = mergeWatchDay(
        existing: const WatchDayRecord(
          date: '2026-12-28',
          sleepMinutes: 450,
          steps: 6400,
          hasBedtime: true,
          source: 'manual',
        ),
        incoming: const WatchDayRecord(
          date: '2026-12-28',
          sleepMinutes: 390,
          sleepScore: 78,
          restingHr: 62,
          steps: 5900,
          source: 'huawei_api',
        ),
      );

      expect(result.changed, isTrue);
      expect(result.merged.sleepMinutes, equals(450));
      expect(result.merged.steps, equals(6400));
      expect(result.merged.restingHr, equals(62));
      expect(result.merged.sleepScore, equals(78));
    });
  });

  group('Integer centavos & Year summary (R-1..R-5, ADR-045, ADR-054)', () {
    test('formats PHP centavos accurately without floating point drift', () {
      expect(formatPhpCentavos(150000), equals('₱1,500'));
      expect(formatPhpCentavos(125075), equals('₱1,250.75'));
      expect(formatPhpCentavos(-4505), equals('-₱45.05'));
    });

    test('uses higher of checkinWater and hydrationCups per day', () {
      final summary = computeYearSummary(
        year: 2026,
        days: const <DailyStatInput>[
          DailyStatInput(
            date: '2026-12-27',
            checkedIn: true,
            checkinWater: 6,
            hydrationCups: 8,
            steps: 7200,
            tasksDone: 4,
            habitTicks: 5,
            moods: <String>['Calm', 'Productive'],
          ),
          DailyStatInput(
            date: '2026-12-28',
            checkedIn: true,
            checkinWater: 9,
            hydrationCups: 7,
            steps: 5100,
            tasksDone: 3,
            habitTicks: 4,
            moods: <String>['Calm'],
          ),
        ],
        monthlyGoals: const <MonthlyGoalInput>[
          MonthlyGoalInput(month: 12, achieved: true),
          MonthlyGoalInput(month: 12, achieved: false),
        ],
        totalSpentCentavos: 342550,
        totalSavedCentavos: 1200000,
      );

      expect(summary.totalWaterGlasses, equals(17));
      expect(summary.averageWaterPerLoggedDay, equals(8.5));
      expect(summary.bestStepDay, equals('2026-12-27'));
      expect(summary.topMoods.first['mood'], equals('calm'));
      expect(summary.monthGoalBoxes[11].done, equals(1));
      expect(summary.monthGoalBoxes[11].total, equals(2));
    });
  });
}
