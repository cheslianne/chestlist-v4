import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/photos.dart';
import '../data/pursuits_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../security/crypto.dart';
import '../services/book_catalog.dart';
import 'extras.dart' show photoSavedRule, photoUploadRule;

const Rule _title = Text(trim: true, min: 1, max: 140);
const Rule _id = Number(whole: true, above: 0, max: 2147483647);
const Rule _year = Number(whole: true, min: 2020, max: 2100);
const Rule _page = Number(whole: true, min: 1, max: maxPages);

Rule _words(int max) => Text(trim: true, max: max).blankAsNull.nullish;

final Map<String, Rule> _bookFields = <String, Rule>{
  'author': _words(100),
  'totalPages': _page.nullish,
  'status': const OneOf(bookStatuses).optional,
  'startedOn': dateText().nullish,
  'finishedOn': dateText().nullish,
  'rating': const Number(whole: true, min: 1, max: 5).nullish,
  'genres': const Items(OneOf(bookGenres), max: maxBookGenres).optional,
  'coverId': _id.nullish,
  'workKey': Text(pattern: bookWorkKey).nullish,
  'hardcoverId': _id.nullish,
  'coverUrl': Text(pattern: hardcoverCover).nullish,
  'review': _words(maxReviewLength),
};
final Map<String, Rule> _courseFields = <String, Rule>{
  'platform': _words(60),
  'url': const Text(trim: true, max: 500).nullish,
  'status': const OneOf(courseStatuses).optional,
  'targetDate': dateText().nullish,
};
final Map<String, Rule> _bucketFields = <String, Rule>{
  'category': const OneOf(bucketCategories).optional,
  'targetYear': _year.nullish,
  'costCentavos': const Number(whole: true, min: 0, max: 100000000000).nullish,
  'savingsGoalId': uuidText().nullish,
  'done': const Flag().optional,
  'doneOn': dateText().nullish,
  'note': _words(500),
};

Rule _new(Map<String, Rule> fields) =>
    Fields(<String, Rule>{'title': _title, ...fields});
Rule _changed(Map<String, Rule> fields) =>
    Fields(<String, Rule>{'title': _title.optional, ...fields});

const Json _deleted = <String, Object?>{'deleted': true};
const Json _updated = <String, Object?>{'updated': true};

ApiError _missing(String what) =>
    ApiError(404, 'NOT_FOUND', 'That $what was not found.');
ApiError _failed(String message) => ApiError(500, 'PURSUITS_ERROR', message);

PursuitsStore _store(Call c) => PursuitsStore(c.db, c.userId, c.now);

/// Library, Learning and Bucket list (ADR-064).
void addPursuitRoutes(ApiRoutes routes) {
  _addLibrary(
      routes, BookCatalog(routes.services.config, routes.services.client));
  _addLearning(routes);
  _addBucket(routes);
}

Json _bookPatch(Json body) => <String, Object?>{
      ...body,
      if (body.containsKey('genres'))
        'genres': body.texts('genres').toSet().toList(),
    };

void _addLibrary(ApiRoutes routes, BookCatalog catalog) {
  final noBook = _missing('book');
  routes
    ..get(
      '/library',
      (c) async {
        final asked = int.tryParse(c.query('year') ?? '') ?? 0;
        return ok(await _store(c).library(
          asked >= 2020 && asked <= 2100
              ? asked
              : int.parse(c.today.substring(0, 4)),
        ));
      },
      fail: _failed('Could not load your library.'),
    )
    ..get(
      '/library/search',
      (c) async {
        final query = (c.query('q') ?? '').trim();
        if (query.length < 2 || query.length > 100) {
          throw const ApiError(
              400, 'INVALID_QUERY', 'Type at least 2 letters.');
        }
        return ok(<String, Object?>{'results': await catalog.search(query)});
      },
      fail: _failed('Could not search for books.'),
    )
    ..post(
      '/library/books',
      (c) async => ok(
        <String, Object?>{
          'book': await _store(c).addBook(<String, Object?>{
            'status': 'reading',
            ..._bookPatch(c.body),
            'startedOn': c.body['startedOn'] ??
                (c.body['status'] == 'want' ? null : c.today),
          }),
        },
        status: 201,
      ),
      body: _new(_bookFields),
      invalid: (code: 'INVALID_BOOK', message: 'Please give the book a title.'),
      fail: _failed('Could not add the book.'),
    )
    ..patch(
      '/library/books/<id>',
      (c) async => ok(<String, Object?>{
        'book': await _store(c).changeBook(c.param('id'), <String, Object?>{
              if (c.body['status'] == 'finished') 'finishedOn': c.today,
              ..._bookPatch(c.body),
            }) ??
            (throw noBook),
      }),
      body: _changed(_bookFields),
      invalid: (code: 'INVALID_BOOK', message: 'Invalid book update.'),
      fail: _failed('Could not update the book.'),
    )
    ..delete(
      '/library/books/<id>',
      (c) async => await _store(c).deleteBook(c.param('id'))
          ? ok(_deleted)
          : throw noBook,
      fail: _failed('Could not remove the book.'),
    )
    ..get(
      '/library/books/<id>/description',
      (c) async {
        final store = _store(c);
        final book = await store.book(c.param('id')) ?? (throw noBook);
        try {
          final about = await catalog.describe(
            workKey: book.filled('workKey') ??
                await _findWorkKey(catalog, store, book),
            hardcoverId: book['hardcoverId'] as int?,
          );
          return ok(<String, Object?>{
            'description': about?.text,
            'source': about?.source,
          });
        } on ApiError catch (error) {
          if (error.code != bookSearchDown.code) rethrow;
          throw ApiError(
            503,
            bookSearchDown.code,
            'The description could not be loaded right now.',
          );
        }
      },
      fail: _failed('Could not load the description.'),
    )
    ..post(
      '/library/books/<id>/page',
      (c) async => ok(<String, Object?>{
        'book': await _store(c).setPage(
              c.param('id'),
              c.body.whole('page'),
              c.body.textOrNull('date') ?? c.today,
            ) ??
            (throw noBook),
      }),
      body: Fields(<String, Rule>{
        'page': const Number(whole: true, min: 0, max: maxPages),
        'date': dateText().optional,
      }),
      invalid: (code: 'INVALID_PAGE', message: 'Please enter a page number.'),
      fail: _failed('Could not save your page.'),
    )
    ..post(
      '/library/quotes',
      (c) async => ok(
        <String, Object?>{
          'quote': await _store(c).addQuote(c.body.text('bookId'),
                  c.body.text('quote'), c.body['page'] as int?) ??
              (throw noBook),
        },
        status: 201,
      ),
      body: Fields(<String, Rule>{
        'bookId': uuidText(),
        'quote': const Text(trim: true, min: 1, max: 600),
        'page': _page.nullish,
      }),
      invalid: (code: 'INVALID_QUOTE', message: 'Please type the quote.'),
      fail: _failed('Could not save the quote.'),
    )
    ..delete(
      '/library/quotes/<id>',
      (c) async => await _store(c).deleteQuote(c.param('id'))
          ? ok(_deleted)
          : throw _missing('quote'),
      fail: _failed('Could not remove the quote.'),
    )
    ..put(
      '/library/goal',
      (c) async {
        final year = c.body.whole('year');
        final books = c.body['targetBooks'] as int?;
        await _store(c).setGoal(year, books);
        return ok(<String, Object?>{'year': year, 'goalBooks': books});
      },
      body: Fields(<String, Rule>{
        'year': _year,
        'targetBooks': const Number(whole: true, min: 1, max: 365).nullable,
      }),
      invalid: (
        code: 'INVALID_GOAL',
        message: 'Choose between 1 and 365 books.',
      ),
      fail: _failed('Could not save your reading goal.'),
    );
}

/// Books picked from the search before work keys were saved: looks the key up
/// once and remembers it.
Future<String?> _findWorkKey(
  BookCatalog catalog,
  PursuitsStore store,
  Json book,
) async {
  if (book['coverId'] == null) return null;
  final found = await catalog.search(takeChars(
    <String>[
      book.text('title'),
      if (book.filled('author') case final String author) author,
    ].join(' '),
    100,
  ));
  final match = found
          .where((f) => f['coverId'] == book['coverId'])
          .firstOrNull ??
      found
          .where((f) =>
              f.filled('author') != null &&
              findSameBook(
                      <Json>[book], f.text('title'), f.textOrNull('author')) !=
                  null)
          .firstOrNull;
  final key = match?.text('key');
  if (key == null || !bookWorkKey.hasMatch(key)) return null;
  await store.changeBook(book.text('id'), <String, Object?>{'workKey': key});
  return key;
}

void _addLearning(ApiRoutes routes) {
  final noCourse = _missing('course');
  final noModule = _missing('module');

  /// The body with a tidy link, when one was sent.
  Json withLink(Json body) {
    if (!body.containsKey('url')) return body;
    final url = normalizeCourseUrl(body.textOrNull('url'));
    if (url == null && body.filled('url') != null) {
      throw const ApiError(
          400, 'INVALID_URL', 'Use a link that starts with https://');
    }
    return <String, Object?>{...body, 'url': url};
  }

  routes
    ..get(
      '/learning/courses',
      (c) async =>
          ok(<String, Object?>{'courses': await _store(c).courses(c.today)}),
      fail: _failed('Could not load your courses.'),
    )
    ..post(
      '/learning/courses',
      (c) async => ok(
        <String, Object?>{
          'course': await _store(c).addCourse(
            <String, Object?>{'status': 'in_progress', ...withLink(c.body)},
            c.body.texts('modules'),
            c.today,
          ),
        },
        status: 201,
      ),
      body: _new(<String, Rule>{
        ..._courseFields,
        'modules': const Items(_title, max: 100).optional,
      }),
      invalid: (
        code: 'INVALID_COURSE',
        message: 'Please give the course a name.',
      ),
      fail: _failed('Could not add the course.'),
    )
    ..patch(
      '/learning/courses/<id>',
      (c) async => await _store(c).changeCourse(c.param('id'), withLink(c.body))
          ? ok(_updated)
          : throw noCourse,
      body: _changed(_courseFields),
      invalid: (code: 'INVALID_COURSE', message: 'Invalid course update.'),
      fail: _failed('Could not update the course.'),
    )
    ..delete(
      '/learning/courses/<id>',
      (c) async => await _store(c).deleteCourse(c.param('id'))
          ? ok(_deleted)
          : throw noCourse,
      fail: _failed('Could not remove the course.'),
    )
    ..post(
      '/learning/courses/<id>/modules',
      (c) async =>
          await _store(c).addModule(c.param('id'), c.body.text('title'))
              ? ok(const <String, Object?>{'added': true}, status: 201)
              : throw noCourse,
      body: Fields(const <String, Rule>{'title': _title}),
      invalid: (code: 'INVALID_MODULE', message: 'Please name the module.'),
      fail: _failed('Could not add the module.'),
    )
    ..post(
      '/learning/courses/<id>/log',
      (c) async => await _store(c).logStudy(
        c.param('id'),
        c.body.textOrNull('date') ?? c.today,
        c.body.whole('minutes'),
      )
          ? ok(const <String, Object?>{'logged': true})
          : throw noCourse,
      body: Fields(
        <String, Rule>{
          'minutes': const Number(whole: true, min: -1440, max: 1440),
          'date': dateText().optional,
        },
        check: (body) => body['minutes'] != 0,
      ),
      invalid: (
        code: 'INVALID_LOG',
        message: 'Enter the minutes you studied.',
      ),
      fail: _failed('Could not log your study time.'),
    )
    ..patch(
      '/learning/modules/<id>',
      (c) async => await _store(c).changeModule(c.param('id'), c.body, c.today)
          ? ok(_updated)
          : throw noModule,
      body: _changed(<String, Rule>{'done': const Flag().optional}),
      invalid: (code: 'INVALID_MODULE', message: 'Invalid module update.'),
      fail: _failed('Could not update the module.'),
    )
    ..delete(
      '/learning/modules/<id>',
      (c) async => await _store(c).deleteModule(c.param('id'))
          ? ok(_deleted)
          : throw noModule,
      fail: _failed('Could not remove the module.'),
    );
}

void _addBucket(ApiRoutes routes) {
  final noItem = _missing('item');
  routes
    ..get(
      '/bucket',
      (c) async => ok(<String, Object?>{'items': await _store(c).bucket()}),
      fail: _failed('Could not load your bucket list.'),
    )
    ..post(
      '/bucket',
      (c) async => ok(
        <String, Object?>{
          'item': await _store(c).addToBucket(<String, Object?>{
            'category': 'experience',
            'done': false,
            ...c.body,
            'doneOn': c.body.flag('done') ? c.body['doneOn'] ?? c.today : null,
          }),
        },
        status: 201,
      ),
      body: _new(_bucketFields),
      invalid: (
        code: 'INVALID_BUCKET_ITEM',
        message: 'Please name your bucket list item.',
      ),
      fail: _failed('Could not add it to your bucket list.'),
    )
    ..patch(
      '/bucket/<id>',
      (c) async => ok(<String, Object?>{
        'item':
            await _store(c).changeBucketItem(c.param('id'), <String, Object?>{
                  if (c.body.flag('done')) 'doneOn': c.today,
                  ...c.body,
                  if (c.body['done'] == false) 'doneOn': null,
                }) ??
                (throw noItem),
      }),
      body: _changed(_bucketFields),
      invalid: (code: 'INVALID_BUCKET_ITEM', message: 'Invalid update.'),
      fail: _failed('Could not update it.'),
    )
    ..delete(
      '/bucket/<id>',
      (c) async => await _store(c).deleteBucketItem(c.param('id'))
          ? ok(_deleted)
          : throw noItem,
      fail: _failed('Could not remove it.'),
    )
    ..post(
      '/bucket/<id>/photo/upload-url',
      (c) async {
        final key = '${c.userId}/bucket/${c.param('id')}-${newUuid()}.webp';
        return ok(
          <String, Object?>{
            'storageKey': key,
            'mode': 'signed_url',
            'uploadUrl': await Photos(c.db).uploadLink(key),
          },
          status: 201,
        );
      },
      body: photoUploadRule,
      invalid: (
        code: 'INVALID_PHOTO',
        message: 'Use a WebP photo under 500 KB.',
      ),
      fail: _failed('Could not start the upload. Try again.'),
    )
    ..put(
      '/bucket/<id>/photo',
      (c) async {
        final id = c.param('id');
        final key = c.body.text('storageKey');
        if (!isPhotoOf(c.userId, 'bucket', id, key)) {
          throw const ApiError(
            403,
            'INVALID_STORAGE_SCOPE',
            'Storage path does not match your private account folder.',
          );
        }
        final store = _store(c);
        if (!await store.photos.isUploaded(key)) {
          throw const ApiError(
            409,
            'PHOTO_MISSING',
            'The upload did not finish. Please try again.',
          );
        }
        return ok(<String, Object?>{
          'item': await store.setBucketPhoto(id, key) ?? (throw noItem),
        });
      },
      body: photoSavedRule,
      invalid: (
        code: 'INVALID_PHOTO',
        message: 'The photo details are incomplete.',
      ),
      fail: _failed('Could not save the photo.'),
    )
    ..delete(
      '/bucket/<id>/photo',
      (c) async => ok(<String, Object?>{
        'item': await _store(c).setBucketPhoto(c.param('id'), null) ??
            (throw noItem),
      }),
      fail: _failed('Could not remove the photo.'),
    );
}
