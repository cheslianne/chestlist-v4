import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/bookshelf_store.dart';
import '../data/photos.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../security/crypto.dart';
import '../services/ai_json_service.dart';

const Rule _color = Text(trim: true, min: 3, max: 24);
const Rule _side = Number(whole: true, min: 1, max: 4096);

final Rule _book = Fields(<String, Rule>{
  'title': const Text(trim: true, min: 1, max: 80).optional,
  'spineColor': _color.optional,
  'spinePattern': const OneOf(spinePatterns).optional,
  'favoriteQuote': const Text(max: 280).optional,
});
final Rule _day = Fields(<String, Rule>{
  'accentColor': _color.optional,
  'stickerKey': const Text(max: 32).optional,
  'frameStyle': const OneOf(frameStyles).optional,
  'caption': const Text(max: 280).optional,
  'isFavorite': const Flag().optional,
});
final Rule _upload = Fields(<String, Rule>{
  'memoryDate': dateText(),
  'mimeType': const Text(min: 1, max: 40),
  'byteSize': const Number(whole: true, min: 1),
  'width': _side,
  'height': _side,
});
final Rule _saved = Fields(<String, Rule>{
  'photoId': uuidText(),
  'memoryDate': dateText(),
  'storageKey': const Text(min: 5, max: 260),
  'thumbKey': const Text(min: 5, max: 260),
  'width': _side,
  'height': _side,
  'byteSize': const Number(whole: true, min: 1, max: maxMemoryPhotoBytes),
  'imageBase64': const Text(max: 1000000).optional,
  'thumbBase64': const Text(max: 350000).optional,
});

BookshelfStore _store(Call c) => BookshelfStore(c.db, c.userId, c.now);

({int year, int month}) _period(Call c) {
  final year = int.tryParse(c.param('year')) ?? 0;
  final month = int.tryParse(c.param('month')) ?? 0;
  if (year < 2000 || year > 2100 || month < 1 || month > 12) {
    throw const ApiError(
      400,
      'INVALID_BOOK_PERIOD',
      'Choose a valid year and month (1–12).',
    );
  }
  return (year: year, month: month);
}

String _date(Call c) {
  final date = c.param('date');
  if (isoDateOnly.hasMatch(date)) return date;
  throw const ApiError(
      400, 'INVALID_MEMORY_DATE', 'Use YYYY-MM-DD date format.');
}

/// Photo books. They open without the diary PIN.
void addBookshelfRoutes(ApiRoutes routes) {
  routes
    ..get(
      '/years',
      (c) async {
        final asked = jsNumber(c.query('year'));
        final year = asked.isFinite && asked != 0
            ? asked.floor()
            : int.parse(c.today.substring(0, 4));
        return ok(await _store(c).shelf(year.clamp(2000, 2100)));
      },
      fail: const ApiError(500, 'BOOKSHELF_YEARS_ERROR',
          'Could not load your bookshelf right now.'),
    )
    ..get(
      '/books/<year>/<month>',
      (c) async {
        final (:year, :month) = _period(c);
        return ok(await _store(c).book(year, month));
      },
      fail: const ApiError(500, 'BOOK_LOAD_ERROR',
          'Could not open this monthly book right now.'),
    )
    ..put(
      '/books/<year>/<month>',
      (c) async {
        final (:year, :month) = _period(c);
        return ok(<String, Object?>{
          'book': await _store(c).saveBook(year, month, c.body),
        });
      },
      before: _period,
      body: _book,
      invalid: (
        code: 'INVALID_BOOK_UPDATE',
        message: 'Please check your book title, spine style, or quote length.',
      ),
      fail: const ApiError(
          500, 'BOOK_SAVE_ERROR', 'Could not save your monthly book details.'),
    )
    ..put(
      '/days/<date>',
      (c) async => ok(<String, Object?>{
        'day': await _store(c).saveDay(_date(c), c.body),
      }),
      before: _date,
      body: _day,
      invalid: (
        code: 'INVALID_DAY_UPDATE',
        message:
            'Please keep captions under 280 characters and choose a valid frame style.',
      ),
      fail: const ApiError(
          500, 'DAY_SAVE_ERROR', 'Could not save your day memory right now.'),
    )
    ..delete(
      '/days/<date>',
      (c) async => ok(<String, Object?>{
        'deleted': await _store(c).deleteDay(_date(c)),
      }),
      fail: const ApiError(500, 'DAY_DELETE_ERROR',
          'Could not delete this day memory right now.'),
    )
    ..post(
      '/upload-url',
      (c) async {
        final date = c.body.text('memoryDate');
        await _refuseBadPhoto(c, mimeType: c.body.text('mimeType'));
        final id = newUuid();
        final keys = memoryPhotoKeys(
          c.userId,
          int.parse(date.substring(0, 4)),
          int.parse(date.substring(5, 7)),
          id,
        );
        final photos = Photos(c.db);
        final (upload, thumb) = await (
          photos.uploadLink(keys.storageKey),
          photos.uploadLink(keys.thumbKey),
        ).wait;
        return ok(
          <String, Object?>{
            'photoId': id,
            'storageKey': keys.storageKey,
            'thumbKey': keys.thumbKey,
            'mode': 'signed_url',
            'uploadUrl': upload,
            'thumbUploadUrl': thumb,
          },
          status: 201,
        );
      },
      body: _upload,
      invalid: (
        code: 'INVALID_UPLOAD_REQUEST',
        message:
            'Photo upload requires WebP format, dimensions, and size under 500 KB.',
      ),
      fail: const ApiError(500, 'UPLOAD_URL_ERROR',
          'Could not prepare a private photo upload link right now.'),
    )
    ..post(
      '/photos',
      (c) async {
        for (final key in const <String>['storageKey', 'thumbKey']) {
          final path = c.body.text(key);
          if (!path.startsWith('${c.userId}/') || path.contains('..')) {
            throw const ApiError(
              403,
              'INVALID_STORAGE_SCOPE',
              'Storage path does not match your private account folder.',
            );
          }
        }
        if (!_isWebpOrNone(c.body.filled('imageBase64'))) {
          throw const ApiError(
            400,
            'INVALID_WEBP_PAYLOAD',
            'Only valid WebP images under 500 KB are accepted.',
          );
        }
        if (!_isWebpOrNone(c.body.filled('thumbBase64'))) {
          throw const ApiError(400, 'INVALID_WEBP_THUMBNAIL',
              'Thumbnail must be a valid WebP image.');
        }
        await _refuseBadPhoto(c, mimeType: 'image/webp');
        final photo =
            await _store(c).addPhoto(c.body.text('memoryDate'), c.body);
        if (photo == null) {
          throw const ApiError(
            409,
            'DAILY_PHOTO_LIMIT_REACHED',
            'Each day holds up to 5 photos so your monthly book stays fast.',
          );
        }
        return ok(<String, Object?>{'photo': photo}, status: 201);
      },
      body: _saved,
      invalid: (
        code: 'INVALID_PHOTO_COMMIT',
        message: 'Photo details are incomplete or exceed the 500 KB WebP cap.',
      ),
      fail: const ApiError(
          500, 'PHOTO_SAVE_ERROR', 'Could not save your photo right now.'),
    )
    ..delete(
      '/photos/<id>',
      (c) async => await _store(c).deletePhoto(c.param('id'))
          ? ok(const <String, Object?>{'deleted': true})
          : throw const ApiError(404, 'PHOTO_NOT_FOUND', 'Photo not found.'),
      fail: const ApiError(
          500, 'PHOTO_DELETE_ERROR', 'Could not remove that photo right now.'),
    );
}

Future<void> _refuseBadPhoto(Call c, {required String mimeType}) async {
  final problem = checkMemoryPhoto(
    mimeType: mimeType,
    byteSize: c.body.numOrNull('byteSize')!,
    photosThatDay: await _store(c).photosOn(c.body.text('memoryDate')),
    width: c.body.numOrNull('width')!,
    height: c.body.numOrNull('height')!,
  );
  if (problem != null) {
    throw ApiError(problem.status, problem.code, problem.message);
  }
}

/// Photos go straight to Storage. One sent along is only checked, never kept.
bool _isWebpOrNone(String? sent) {
  if (sent == null) return true;
  final bytes = decodePhoto(sent);
  return bytes.length <= maxMemoryPhotoBytes &&
      detectImageMime(bytes) == 'image/webp';
}
