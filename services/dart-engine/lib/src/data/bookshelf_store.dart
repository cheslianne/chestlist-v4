import 'package:chestlist_dart/chestlist_dart.dart';

import 'photos.dart';
import 'store.dart';
import 'supabase.dart';

const Map<String, String> _dayColumns = <String, String>{
  'accentColor': 'accent_color',
  'stickerKey': 'sticker_key',
  'frameStyle': 'frame_style',
  'caption': 'caption',
  'isFavorite': 'is_favorite',
};

/// Monthly photo books (ADR-017).
class BookshelfStore extends Store {
  BookshelfStore(super.db, super.userId, super.now) : photos = Photos(db);

  final Photos photos;

  // Books ------------------------------------------------------------------------

  /// The twelve books of a year, and the years that have any.
  Future<Json> shelf(int year) async {
    final (everyYear, rows) = await (
      db.selectAll('memory_books', mine,
          columns: 'id,year', order: 'year.desc,id.asc'),
      db.select('memory_books', <String, Object>{...mine, 'year': year},
          order: 'month.asc'),
    ).wait;
    final books = <int, Json>{
      for (final row in rows) row.whole('month'): _book(row),
    };
    final days = books.isEmpty
        ? const <Json>[]
        : await db.select(
            'memory_days',
            <String, Object>{
              ...mine,
              'book_id': oneOf(books.values.map((b) => b.text('id'))),
            },
            columns: 'id,book_id,is_favorite,memory_date',
            order: 'memory_date.desc',
          );
    final thumbs = <String, List<String>>{};
    for (final photo in await _photosOf(days)) {
      (thumbs[photo.text('day_id')] ??= <String>[])
          .add(photo.text('thumb_key'));
    }
    List<Json> daysOf(Json book) =>
        days.where((d) => d['book_id'] == book['id']).toList();
    List<String> thumbsOf(Json day) => thumbs[day['id']] ?? const <String>[];

    final covers = <int, String>{
      for (final MapEntry(key: month, value: book) in books.entries)
        if (daysOf(book).expand(thumbsOf).firstOrNull case final String key)
          month: key,
    };
    final links = await photos.links(covers.values);
    return <String, Object?>{
      'year': year,
      'availableYears': (<int>{
        year,
        for (final row in everyYear) row.whole('year'),
      }.toList()
        ..sort((a, b) => b.compareTo(a))),
      'books': <Json>[
        for (var month = 1; month <= 12; month += 1)
          if (books[month] case final Json book)
            <String, Object?>{
              'id': book['id'],
              'year': year,
              'month': month,
              'title': book['title'],
              'spineColor': book['spineColor'],
              'spinePattern': book['spinePattern'],
              'favoriteQuote': book['favoriteQuote'],
              'dayCount': daysOf(book).length,
              'photoCount': daysOf(book).expand(thumbsOf).length,
              'favoriteCount':
                  daysOf(book).where((d) => d.flag('is_favorite')).length,
              'coverThumbUrl':
                  covers[month] == null ? null : links[covers[month]] ?? '',
              'hasCustomMeta': book['title'] != defaultBookTitle(year, month) ||
                  book.text('favoriteQuote').trim().isNotEmpty ||
                  book['spinePattern'] != 'linen',
            }
          else
            <String, Object?>{
              'id': null,
              'year': year,
              'month': month,
              'title': defaultBookTitle(year, month),
              'spineColor': defaultSpineColor(month),
              'spinePattern': 'linen',
              'favoriteQuote': '',
              'dayCount': 0,
              'photoCount': 0,
              'favoriteCount': 0,
              'coverThumbUrl': null,
              'hasCustomMeta': false,
            },
      ],
    };
  }

  /// One month with its days and photos.
  Future<Json> book(int year, int month) async {
    final row = await db.find('memory_books', _month(year, month));
    if (row == null) {
      return <String, Object?>{
        'book': <String, Object?>{
          ..._book(<String, Object?>{'year': year, 'month': month}),
          'id': 'draft-$year-$month',
          'createdAt': nowIso,
          'updatedAt': nowIso,
        },
        'days': const <Json>[],
      };
    }
    final book = _book(row);
    final days = await db.select(
      'memory_days',
      <String, Object>{...mine, 'book_id': book.text('id')},
      order: 'memory_date.asc',
    );
    return <String, Object?>{'book': book, 'days': await _withPhotos(days)};
  }

  Future<Json> saveBook(int year, int month, Json patch) async {
    final before = await _bookRow(year, month);
    final title = patch.text('title');
    return _book(
      await change('memory_books', before.text('id'), <String, Object?>{
            if (title.isNotEmpty) 'title': title,
            if (patch.containsKey('spineColor'))
              'spine_color': patch['spineColor'],
            if (patch.containsKey('spinePattern'))
              'spine_pattern': patch['spinePattern'],
            if (patch.containsKey('favoriteQuote'))
              'favorite_quote': patch.text('favoriteQuote').trim(),
            'updated_at': nowIso,
          }) ??
          (throw const DbError(404)),
    );
  }

  Where _month(int year, int month) =>
      <String, Object>{...mine, 'year': year, 'month': month};

  /// The month's book, made the first time something goes in it.
  Future<Json> _bookRow(int year, int month) async =>
      await db.find('memory_books', _month(year, month)) ??
      await db.upsert(
        'memory_books',
        <String, Object?>{
          'user_id': userId,
          'year': year,
          'month': month,
          'title': defaultBookTitle(year, month),
          'spine_color': defaultSpineColor(month),
          'spine_pattern': 'linen',
          'favorite_quote': '',
          'updated_at': nowIso,
        },
        onConflict: 'user_id,year,month',
      );

  Json _book(Json row) {
    final year = row.whole('year');
    final month = row.whole('month');
    return <String, Object?>{
      'id': '${row['id']}',
      'year': year,
      'month': month,
      'title': row.filled('title') ?? defaultBookTitle(year, month),
      'spineColor': row.filled('spine_color') ?? defaultSpineColor(month),
      'spinePattern': row.filled('spine_pattern') ?? 'linen',
      'favoriteQuote': row.text('favorite_quote'),
      'createdAt': row.filled('created_at') ?? nowIso,
      'updatedAt': row.filled('updated_at') ?? nowIso,
    };
  }

  // Days -------------------------------------------------------------------------

  Where _day(String date) => <String, Object>{...mine, 'memory_date': date};

  Future<Json> saveDay(String date, Json patch) async =>
      (await _withPhotos(<Json>[await _saveDay(date, patch)])).single;

  Future<Json> _saveDay(String date, Json patch) async {
    final book = _book(await _bookRow(
      int.parse(date.substring(0, 4)),
      int.parse(date.substring(5, 7)),
    ));
    final before = await db.find('memory_days', _day(date));
    return db.upsert(
      'memory_days',
      <String, Object?>{
        'user_id': userId,
        'book_id': book['id'],
        'memory_date': date,
        'accent_color': before?['accent_color'] ?? book['spineColor'],
        'sticker_key': before?.text('sticker_key') ?? '',
        'frame_style': before?['frame_style'] ?? 'instant_print',
        'caption': before?.text('caption') ?? '',
        'is_favorite': before?.flag('is_favorite') ?? false,
        ...toColumns(
          <String, Object?>{
            ...patch,
            if (patch.containsKey('caption'))
              'caption': patch.text('caption').trim(),
          },
          _dayColumns,
        ),
        'updated_at': nowIso,
      },
      onConflict: 'user_id,memory_date',
    );
  }

  /// Removes a day with its photos.
  Future<bool> deleteDay(String date) async {
    final day = await db.find('memory_days', _day(date), columns: 'id');
    if (day == null) return false;
    final id = day.text('id');
    final gone = await _photosOf(<Json>[day]);
    await db.delete('memory_photos', <String, Object>{...mine, 'day_id': id});
    await remove('memory_days', id);
    await photos.remove(<String>[for (final photo in gone) ..._files(photo)]);
    return true;
  }

  Future<List<Json>> _withPhotos(List<Json> days) async {
    final rows = await _photosOf(days);
    final links = await photos.links(rows.expand(_files));
    return <Json>[
      for (final day in days)
        <String, Object?>{
          'id': '${day['id']}',
          'bookId': '${day['book_id']}',
          'memoryDate': '${day['memory_date']}',
          'accentColor': day.filled('accent_color') ?? defaultSpineColor(1),
          'stickerKey': day.text('sticker_key'),
          'frameStyle': day.filled('frame_style') ?? 'instant_print',
          'caption': day.text('caption'),
          'isFavorite': day.flag('is_favorite'),
          'photos': <Json>[
            for (final row in rows)
              if (row['day_id'] == day['id']) _photo(row, links),
          ],
          'updatedAt': '${day['updated_at']}',
        },
    ];
  }

  // Photos -----------------------------------------------------------------------

  Future<int> photosOn(String date) async {
    final day = await db.find('memory_days', _day(date), columns: 'id');
    return day == null
        ? 0
        : db.count('memory_photos',
            <String, Object>{...mine, 'day_id': day.text('id')});
  }

  /// Puts an uploaded photo in the day's first free place. Null when the day
  /// is full.
  Future<Json?> addPhoto(String date, Json photo) async {
    final day = await _saveDay(date, const <String, Object?>{});
    final taken = <int>{
      for (final row in await _photosOf(<Json>[day])) row.whole('sort_order'),
    };
    if (taken.length >= maxPhotosPerDay) return null;
    final row = await db.insert('memory_photos', <String, Object?>{
      'id': photo['photoId'],
      'user_id': userId,
      'day_id': day['id'],
      'storage_key': photo['storageKey'],
      'thumb_key': photo['thumbKey'],
      'width': photo['width'],
      'height': photo['height'],
      'byte_size': photo['byteSize'],
      'sort_order': Iterable<int>.generate(maxPhotosPerDay).firstWhere((place) {
        return !taken.contains(place);
      }),
    });
    return _photo(row, await photos.links(_files(row)));
  }

  Future<bool> deletePhoto(String id) async {
    final row = await db.find('memory_photos', owned(id),
        columns: 'id,storage_key,thumb_key');
    if (row == null) return false;
    await remove('memory_photos', id);
    await photos.remove(_files(row));
    return true;
  }

  /// In their order. A hundred days at a time, so that neither the address nor
  /// the answer gets too long.
  Future<List<Json>> _photosOf(List<Json> days) async => <Json>[
        for (var at = 0; at < days.length; at += 100)
          ...await db.select(
            'memory_photos',
            <String, Object>{
              ...mine,
              'day_id': oneOf(days.skip(at).take(100).map((d) => '${d['id']}')),
            },
            order: 'sort_order.asc',
          ),
      ];

  List<String> _files(Json photo) =>
      <String>[photo.text('storage_key'), photo.text('thumb_key')];

  Json _photo(Json row, Map<String, String> links) {
    final image = links[row['storage_key']] ?? '';
    return <String, Object?>{
      'id': '${row['id']}',
      'dayId': '${row['day_id']}',
      'storageKey': row['storage_key'],
      'thumbKey': row['thumb_key'],
      'imageUrl': image,
      'thumbUrl': links[row['thumb_key']] ?? image,
      'width': row['width'],
      'height': row['height'],
      'byteSize': row['byte_size'],
      'sortOrder': row['sort_order'],
      'createdAt': '${row['created_at']}',
    };
  }
}
