import 'package:chestlist_dart/chestlist_dart.dart';

import 'supabase.dart';

/// Reads and writes one person's rows. Every query names the owner as well as
/// relying on row level security.
abstract class Store {
  const Store(this.db, this.userId, this.now);

  final Db db;
  final String userId;
  final DateTime now;

  String get nowIso => isoMillis(now);
  Where get mine => <String, Object>{'user_id': userId};
  Where owned(String id) => <String, Object>{'id': id, 'user_id': userId};

  /// The changed row, or null when it is not there.
  Future<Json?> change(String table, String id, Json values) async =>
      (await db.update(table, owned(id), values)).firstOrNull;

  Future<bool> remove(String table, String id) async =>
      await db.delete(table, owned(id)) > 0;
}

/// The sent fields under their column names. Fields that were not sent are
/// left out, so they stay as they are.
Json toColumns(Json patch, Map<String, String> columns) => <String, Object?>{
      for (final MapEntry(:key, :value) in columns.entries)
        if (patch.containsKey(key)) value: patch[key],
    };

/// `HH:MM` from a database time.
String? shortTime(Object? value) =>
    value is String ? takeChars(value, 5) : null;

/// [fallback] when a part of the page that is not essential cannot be read.
Future<T> softly<T>(Future<T> read, T fallback) async {
  try {
    return await read;
  } catch (_) {
    // Also errors: reads made together fail with one.
    return fallback;
  }
}

/// The fields that have a value.
Json withoutNulls(Json row) => <String, Object?>{
      for (final MapEntry(:key, :value) in row.entries)
        if (value != null) key: value,
    };
