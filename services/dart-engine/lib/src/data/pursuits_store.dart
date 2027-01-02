import 'package:chestlist_dart/chestlist_dart.dart';

import '../http/json.dart';
import 'photos.dart';
import 'store.dart';
import 'supabase.dart';

const Map<String, String> _bookColumns = <String, String>{
  'title': 'title',
  'author': 'author',
  'totalPages': 'total_pages',
  'status': 'status',
  'startedOn': 'started_on',
  'finishedOn': 'finished_on',
  'rating': 'rating',
  'genres': 'genres',
  'coverId': 'cover_id',
  'workKey': 'work_key',
  'hardcoverId': 'hardcover_id',
  'coverUrl': 'cover_url',
  'review': 'review',
};
const Map<String, String> _courseColumns = <String, String>{
  'title': 'title',
  'platform': 'platform',
  'url': 'url',
  'status': 'status',
  'targetDate': 'target_date',
};
const Map<String, String> _bucketColumns = <String, String>{
  'title': 'title',
  'category': 'category',
  'targetYear': 'target_year',
  'costCentavos': 'cost_centavos',
  'savingsGoalId': 'savings_goal_id',
  'done': 'done',
  'doneOn': 'done_on',
  'note': 'note',
};

/// Library, Learning and Bucket list (ADR-064).
class PursuitsStore extends Store {
  PursuitsStore(super.db, super.userId, super.now) : photos = Photos(db);

  final Photos photos;

  Future<Json> _add(String table, Json row) =>
      db.insert(table, <String, Object?>{'user_id': userId, ...row});

  // Library ------------------------------------------------------------------------

  Future<Json> library(int year) async {
    final (books, quotes, logs, goal) = await (
      db.selectAll('books', mine, order: 'created_at.desc,id.desc'),
      db.select('book_quotes', mine, order: 'created_at.desc', limit: 200),
      db.selectAll(
        'reading_logs',
        <String, Object>{
          ...mine,
          'log_date': between('$year-01-01', '$year-12-31'),
        },
        order: 'log_date.asc,id.asc',
      ),
      db.find('reading_goals', <String, Object>{...mine, 'year': year}),
    ).wait;
    return <String, Object?>{
      'year': year,
      'books': books.map(_book).toList(),
      'quotes': quotes.map(_quote).toList(),
      'logs': <Json>[
        for (final log in logs)
          <String, Object?>{
            'bookId': '${log['book_id']}',
            'date': '${log['log_date']}',
            'pages': log['pages'],
          },
      ],
      'goalBooks': goal?['target_books'],
    };
  }

  Future<Json?> book(String id) async {
    final row = await db.find('books', owned(id));
    return row == null ? null : _book(row);
  }

  Future<Json> addBook(Json book) async =>
      _book(await _add('books', toColumns(book, _bookColumns)));

  Future<Json?> changeBook(String id, Json patch) => _changeBook(
        id,
        toColumns(patch, _bookColumns),
      );

  Future<Json?> _changeBook(String id, Json columns) async {
    final row = await change(
        'books', id, <String, Object?>{...columns, 'updated_at': nowIso});
    return row == null ? null : _book(row);
  }

  Future<bool> deleteBook(String id) => remove('books', id);

  /// Moves the bookmark and counts the difference as pages read on [date].
  Future<Json?> setPage(String id, int page, String date) async {
    final before = await book(id);
    if (before == null) return null;
    final total = before['totalPages'] as int?;
    final next = clampPage(page, total);
    final read = next - before.whole('currentPage');
    if (read != 0) {
      final log = await db.find('reading_logs',
          <String, Object>{...mine, 'book_id': id, 'log_date': date});
      final pages = (log?.whole('pages') ?? 0) + read;
      await db.upsert(
        'reading_logs',
        <String, Object?>{
          'user_id': userId,
          'book_id': id,
          'log_date': date,
          'pages': pages < 0 ? 0 : pages,
        },
        onConflict: 'book_id,log_date',
      );
    }
    final isDone = total != null && next >= total;
    return _changeBook(id, <String, Object?>{
      'current_page': next,
      if (isDone && before['status'] != 'finished') ...<String, Object?>{
        'status': 'finished',
        'finished_on': date,
      },
      if (!isDone &&
          before['status'] == 'want' &&
          next > 0) ...<String, Object?>{
        'status': 'reading',
        'started_on': before['startedOn'] ?? date,
      },
    });
  }

  /// Null when the book is not theirs.
  Future<Json?> addQuote(String bookId, String quote, int? page) async =>
      await db.find('books', owned(bookId), columns: 'id') == null
          ? null
          : _quote(await _add('book_quotes', <String, Object?>{
              'book_id': bookId,
              'quote': quote,
              'page': page,
            }));

  Future<bool> deleteQuote(String id) => remove('book_quotes', id);

  Future<void> setGoal(int year, int? books) => books == null
      ? db.delete('reading_goals', <String, Object>{...mine, 'year': year})
      : db.upsert(
          'reading_goals',
          <String, Object?>{
            'user_id': userId,
            'year': year,
            'target_books': books,
          },
          onConflict: 'user_id,year',
        );

  Json _book(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'currentPage': row.whole('current_page'),
        for (final MapEntry(:key, :value) in _bookColumns.entries)
          key: row[value],
        'genres': row['genres'] ?? const <String>[],
        'createdAt': '${row['created_at']}',
      };

  Json _quote(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'bookId': '${row['book_id']}',
        'quote': row['quote'],
        'page': row['page'],
        'createdAt': '${row['created_at']}',
      };

  // Learning -----------------------------------------------------------------------

  Future<List<Json>> courses(String today) async {
    final (courses, modules, logs) = await (
      db.selectAll('courses', mine, order: 'created_at.desc,id.desc'),
      db.selectAll('course_modules', mine,
          order: 'sort_order.asc,created_at.asc,id.asc'),
      db.selectAll('learning_logs', mine, order: 'log_date.asc,id.asc'),
    ).wait;
    final weekStart = addCalendarDays(today, -6);
    return <Json>[
      for (final row in courses)
        () {
          final studied = logs.where(
              (l) => l['course_id'] == row['id'] && l.whole('minutes') > 0);
          int minutes(Iterable<Json> of) =>
              of.fold(0, (sum, log) => sum + log.whole('minutes'));
          return <String, Object?>{
            'id': '${row['id']}',
            for (final MapEntry(:key, :value) in _courseColumns.entries)
              key: row[value],
            'createdAt': '${row['created_at']}',
            'modules': <Json>[
              for (final module in modules)
                if (module['course_id'] == row['id'])
                  <String, Object?>{
                    'id': '${module['id']}',
                    'courseId': '${module['course_id']}',
                    'title': module['title'],
                    'done': module.flag('done'),
                    'doneOn': module['done_on'],
                    'sortOrder': module.whole('sort_order'),
                  },
            ],
            'minutesLogged': minutes(studied),
            'minutesThisWeek': minutes(studied.where((l) =>
                l.text('log_date').compareTo(weekStart) >= 0 &&
                l.text('log_date').compareTo(today) <= 0)),
            'lastLoggedOn': studied.lastOrNull?.text('log_date'),
          };
        }(),
    ];
  }

  Future<Json> addCourse(
      Json course, List<String> modules, String today) async {
    final id =
        (await _add('courses', toColumns(course, _courseColumns))).text('id');
    if (modules.isNotEmpty) {
      await db.insertAll('course_modules', <Json>[
        for (final (place, title) in modules.indexed)
          <String, Object?>{
            'user_id': userId,
            'course_id': id,
            'title': title,
            'sort_order': place,
          },
      ]);
    }
    return (await courses(today)).firstWhere((c) => c['id'] == id);
  }

  Future<bool> changeCourse(String id, Json patch) async =>
      await change('courses', id, <String, Object?>{
        ...toColumns(patch, _courseColumns),
        'updated_at': nowIso,
      }) !=
      null;

  Future<bool> deleteCourse(String id) => remove('courses', id);

  Future<bool> _hasCourse(String id) async =>
      await db.find('courses', owned(id), columns: 'id') != null;

  Future<bool> addModule(String courseId, String title) async {
    if (!await _hasCourse(courseId)) return false;
    await _add('course_modules', <String, Object?>{
      'course_id': courseId,
      'title': title,
      'sort_order': await db.count(
          'course_modules', <String, Object>{...mine, 'course_id': courseId}),
    });
    return true;
  }

  Future<bool> changeModule(String id, Json patch, String today) async {
    final columns = <String, Object?>{
      if (patch.containsKey('title')) 'title': patch['title'],
      if (patch['done'] case final bool done) ...<String, Object?>{
        'done': done,
        'done_on': done ? today : null,
      },
    };
    return columns.isEmpty
        ? await db.find('course_modules', owned(id), columns: 'id') != null
        : await change('course_modules', id, columns) != null;
  }

  Future<bool> deleteModule(String id) => remove('course_modules', id);

  /// Adds to the day's minutes; a negative number takes some back.
  Future<bool> logStudy(String courseId, String date, int minutes) async {
    if (!await _hasCourse(courseId)) return false;
    final log = await db.find('learning_logs',
        <String, Object>{...mine, 'course_id': courseId, 'log_date': date});
    await db.upsert(
      'learning_logs',
      <String, Object?>{
        'user_id': userId,
        'course_id': courseId,
        'log_date': date,
        'minutes': ((log?.whole('minutes') ?? 0) + minutes).clamp(0, 1440),
      },
      onConflict: 'course_id,log_date',
    );
    return true;
  }

  // Bucket list --------------------------------------------------------------------

  Future<List<Json>> bucket() async => _withPhotos(
        await db.selectAll('bucket_items', mine,
            order: 'done.asc,created_at.desc,id.desc'),
      );

  Future<Json> addToBucket(Json item) async {
    await _checkSavingsGoal(item);
    return _item(
        await _add('bucket_items', toColumns(item, _bucketColumns)), null);
  }

  Future<Json?> changeBucketItem(String id, Json patch) async {
    await _checkSavingsGoal(patch);
    return _one(
      await change('bucket_items', id, <String, Object?>{
        ...toColumns(patch, _bucketColumns),
        'updated_at': nowIso,
      }),
    );
  }

  Future<bool> deleteBucketItem(String id) async {
    final before =
        await db.find('bucket_items', owned(id), columns: 'photo_key');
    final deleted = await remove('bucket_items', id);
    await photos.remove(<String>[
      if (before?.filled('photo_key') case final String key) key,
    ]);
    return deleted;
  }

  /// Shows an uploaded photo, or none, and removes the one before.
  Future<Json?> setBucketPhoto(String id, String? key) async {
    final before =
        await db.find('bucket_items', owned(id), columns: 'photo_key');
    if (before == null) return null;
    final saved = await _one(
      await change('bucket_items', id,
          <String, Object?>{'photo_key': key, 'updated_at': nowIso}),
    );
    final old = before.filled('photo_key');
    if (old != null && old != key) await photos.remove(<String>[old]);
    return saved;
  }

  Future<void> _checkSavingsGoal(Json item) async {
    final goal = item.filled('savingsGoalId');
    if (goal != null &&
        await db.find('savings_goals', owned(goal), columns: 'id') == null) {
      throw const ApiError(
          400, 'INVALID_LINK', 'That savings jar was not found.');
    }
  }

  Future<Json?> _one(Json? row) async =>
      row == null ? null : (await _withPhotos(<Json>[row])).single;

  Future<List<Json>> _withPhotos(List<Json> rows) async {
    final links = await photos.links(<String>[
      for (final row in rows)
        if (row.filled('photo_key') case final String key) key,
    ]);
    return <Json>[
      for (final row in rows) _item(row, links[row['photo_key']]),
    ];
  }

  Json _item(Json row, String? photoUrl) => <String, Object?>{
        'id': '${row['id']}',
        for (final MapEntry(:key, :value) in _bucketColumns.entries)
          key: row[value],
        'photoUrl': photoUrl,
        'createdAt': '${row['created_at']}',
      };
}
