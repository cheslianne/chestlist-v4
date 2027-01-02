import 'package:chestlist_dart/chestlist_dart.dart';

import 'store.dart';
import 'supabase.dart';

const String _bucket = 'memories';

/// Private WebP photos. Storage's own rules keep each person inside the folder
/// named after their id, because requests carry their JWT.
class Photos {
  const Photos(this._db);

  final Db _db;

  /// Links that work for an hour, by photo address. A photo whose link could
  /// not be made is left out.
  Future<Map<String, String>> links(Iterable<String> keys) async {
    final wanted = keys.toSet().toList();
    if (wanted.isEmpty) return const <String, String>{};
    final reply = await softly(
      _db.storage(
        'POST',
        'object/sign/$_bucket',
        body: <String, Object?>{'expiresIn': 3600, 'paths': wanted},
      ),
      null,
    );
    return <String, String>{
      for (final row in jsonRows(reply))
        if (row.filled('signedURL') case final String path)
          row.text('path'): '${_db.baseUrl}/storage/v1$path',
    };
  }

  /// A link the browser sends one photo to.
  Future<String> uploadLink(String key) async {
    final reply = await _db.storage(
      'POST',
      'object/upload/sign/$_bucket/$key',
      body: const <String, Object?>{},
    );
    final path = reply is Json ? reply.filled('url') : null;
    if (path == null) throw const DbError(502, message: 'No upload link.');
    return '${_db.baseUrl}/storage/v1$path';
  }

  Future<bool> isUploaded(String key) async {
    final name = key.split('/').last;
    final found = await softly(
      _db.storage('POST', 'object/list/$_bucket', body: <String, Object?>{
        'prefix': key.substring(0, key.lastIndexOf('/')),
        'search': name,
        'limit': 1,
        'offset': 0,
        'sortBy': const <String, Object?>{'column': 'name', 'order': 'asc'},
      }),
      null,
    );
    return jsonRows(found).any((file) => file['name'] == name);
  }

  /// A photo that stays behind is private and harmless, so failing is fine.
  Future<void> remove(List<String> keys) async {
    if (keys.isEmpty) return;
    await softly(
      _db.storage('DELETE', 'object/$_bucket',
          body: <String, Object?>{'prefixes': keys}),
      null,
    );
  }
}

/// `<userId>/<folder>/<itemId>-<uuid>.webp`, the only shape the photo of an
/// achievement or a bucket list item may have.
bool isPhotoOf(String userId, String folder, String itemId, String key) =>
    key.startsWith('$userId/$folder/$itemId-') &&
    key.endsWith('.webp') &&
    !key.contains('..') &&
    key.split('/').length == 3;
