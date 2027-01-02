import 'package:chestlist_dart/chestlist_dart.dart';

import '../config.dart';
import '../security/crypto.dart';
import 'store.dart';
import 'supabase.dart';

/// How long the diary stays open without being used.
const Duration diaryOpenFor = Duration(minutes: 10);

typedef DiaryLock = ({
  bool isConfigured,
  String pinHash,
  int failedAttempts,
  int lockoutLevel,
  DateTime? lockedUntil,
});

/// The diary, its PIN and who has it open. No person may reach these tables, so
/// the server key is used and every query names the owner.
class NotesStore extends Store {
  NotesStore(super.db, super.userId, super.now, ServerConfig config)
      : _key = config.diaryEncryptionKey;

  final String _key;

  // The lock -------------------------------------------------------------------

  Future<DiaryLock?> lock() async {
    final row = await db.find('notes_security', mine);
    return row == null
        ? null
        : (
            isConfigured: row.flag('is_configured'),
            pinHash: row.text('pin_hash'),
            failedAttempts: row.whole('failed_attempts'),
            lockoutLevel: row.whole('lockout_level'),
            lockedUntil: DateTime.tryParse(row.text('locked_until')),
          );
  }

  /// A new PIN starts with a clean slate.
  Future<void> savePin(String pinHash) => db.upsert(
        'notes_security',
        <String, Object?>{
          'user_id': userId,
          'pin_hash': pinHash,
          'is_configured': true,
          ..._tries(0, 0, null),
        },
        onConflict: 'user_id',
      );

  Future<void> saveTries({
    int failedAttempts = 0,
    int lockoutLevel = 0,
    DateTime? lockedUntil,
  }) =>
      db.update('notes_security', mine,
          _tries(failedAttempts, lockoutLevel, lockedUntil));

  Json _tries(int failed, int level, DateTime? until) => <String, Object?>{
        'failed_attempts': failed,
        'lockout_level': level,
        'locked_until': until == null ? null : isoMillis(until),
        'updated_at': nowIso,
      };

  // Who has it open --------------------------------------------------------------

  /// Opens the diary for one browser. Returns what goes in its cookie; only a
  /// fingerprint of it is saved.
  Future<String> open() async {
    final token = base64UrlBare(randomBytes(32));
    await db.insert('notes_unlock_sessions', <String, Object?>{
      'user_id': userId,
      'token_hash': sha256Hex(token),
      ..._tenMoreMinutes,
    });
    return token;
  }

  /// Whether this browser has the diary open. Asking keeps it open.
  Future<bool> isOpen(String token) async =>
      token.isNotEmpty &&
      (await db.update(
        'notes_unlock_sessions',
        <String, Object>{
          ...mine,
          'token_hash': sha256Hex(token),
          'revoked_at': isNull,
          'expires_at': above(nowIso),
        },
        _tenMoreMinutes,
      ))
          .isNotEmpty;

  Json get _tenMoreMinutes => <String, Object?>{
        'last_activity_at': nowIso,
        'expires_at': isoMillis(now.add(diaryOpenFor)),
      };

  /// Closes the diary for one browser, or everywhere without a [token].
  Future<void> close([String? token]) => db.update(
        'notes_unlock_sessions',
        <String, Object>{
          ...mine,
          if (token != null) 'token_hash': sha256Hex(token),
          'revoked_at': isNull,
        },
        <String, Object?>{'revoked_at': nowIso},
      );

  // Entries ----------------------------------------------------------------------

  /// Newest first. Throws when an entry cannot be read, so a diary never looks
  /// empty by mistake.
  Future<List<Json>> entries() async => <Json>[
        for (final row in await db.selectAll(
          'diary_entries',
          <String, Object>{...mine, 'deleted_at': isNull},
          order: 'created_at.desc,id.desc',
        ))
          _entry(row),
      ];

  /// Null when the id is taken by someone else's entry.
  Future<Json?> saveEntry(Json entry) async {
    final row = <String, Object?>{
      'title': _seal(entry['title']),
      'date': entry['date'],
      'formatted_date': entry['formattedDate'],
      // The text is only ever saved encrypted.
      'content': '',
      'body_ciphertext': encryptText(entry.text('content'), _key),
      'word_count': entry['wordCount'],
      'mood': entry['mood'],
      'mood_source': entry['moodSource'],
      'detected_language': entry['detectedLanguage'],
      'ai_summary': _seal(entry['aiSummary']),
      'ai_energy': entry['aiEnergy'],
      'ai_themes': switch (entry['aiThemes']) {
        final List<Object?> themes => <String>[
            for (final theme in themes) _seal(theme) ?? '',
          ],
        _ => null,
      },
      'analyzed_hash': entry['analyzedHash'],
      'location': _seal(entry['location']),
      'stickers': entry['stickers'],
      'attached_song': entry['attachedSong'],
      'created_at': entry['createdAt'],
      'updated_at': entry['updatedAt'],
    };
    final id = entry.text('id');
    Future<bool> changed() async =>
        await change('diary_entries', id, row) != null;
    if (await changed()) return entry;
    try {
      await db.insert('diary_entries',
          <String, Object?>{'id': id, 'user_id': userId, ...row});
    } on DbError catch (error) {
      // Saved twice at once, or not theirs.
      if (!error.isDuplicate) rethrow;
      if (!await changed()) return null;
    }
    return entry;
  }

  Future<void> deleteEntry(String id) =>
      change('diary_entries', id, <String, Object?>{'deleted_at': nowIso});

  Json _entry(Json row) {
    final body = row.filled('body_ciphertext');
    return withoutNulls(<String, Object?>{
      'id': '${row['id']}',
      'userId': '${row['user_id']}',
      'title': _open(row['title']),
      'date': row['date'],
      'formattedDate': row.filled('formatted_date'),
      // Rows from before encryption still hold plain text.
      'content': isEncrypted(body) ? decryptText(body!, _key) : row['content'],
      'wordCount': row.whole('word_count'),
      'mood': row.filled('mood') ?? 'Calm',
      'moodSource': row.filled('mood_source') ?? 'auto',
      'detectedLanguage': row.filled('detected_language'),
      'aiSummary': _open(row['ai_summary']),
      'aiEnergy': row.filled('ai_energy'),
      'aiThemes': row['ai_themes'] is List
          ? <String>[
              for (final theme in row.texts('ai_themes'))
                if (_open(theme) case final String text) text,
            ]
          : null,
      'analyzedHash': row.filled('analyzed_hash'),
      'location': _open(row['location']),
      'stickers': row['stickers'] is List ? row['stickers'] : const <Object?>[],
      'attachedSong': row['attached_song'],
      'createdAt': row.whole('created_at'),
      'updatedAt': row.whole('updated_at'),
    });
  }

  String? _seal(Object? text) =>
      text is String && text.isNotEmpty ? encryptText(text, _key) : null;

  String? _open(Object? text) => text is! String || text.isEmpty
      ? null
      : isEncrypted(text)
          ? decryptText(text, _key)
          : text;
}

/// Encrypts diary rows saved before encryption covered them. Returns how many
/// changed; running it again changes nothing.
Future<int> encryptOlderDiaryRows(Db serverDb, ServerConfig config) async {
  final key = config.diaryEncryptionKey;
  bool isPlain(Object? text) =>
      text is String && text.isNotEmpty && !isEncrypted(text);
  var changed = 0;
  for (final row in await serverDb.selectAll(
    'diary_entries',
    const <String, Object>{},
    columns:
        'id,user_id,content,body_ciphertext,title,location,ai_summary,ai_themes',
    order: 'id.asc',
  )) {
    final content = row.text('content');
    final themes = row['ai_themes'];
    final patch = <String, Object?>{
      if (content.isNotEmpty) ...<String, Object?>{
        if (!isEncrypted(row['body_ciphertext']))
          'body_ciphertext': encryptText(content, key),
        'content': '',
      },
      for (final column in const <String>['title', 'location', 'ai_summary'])
        if (isPlain(row[column])) column: encryptText(row.text(column), key),
      if (themes is List && themes.any(isPlain))
        'ai_themes': <Object?>[
          for (final theme in themes)
            isPlain(theme) ? encryptText('$theme', key) : theme,
        ],
    };
    if (patch.isEmpty) continue;
    await serverDb.update(
      'diary_entries',
      <String, Object>{'id': '${row['id']}', 'user_id': '${row['user_id']}'},
      patch,
    );
    changed += 1;
  }
  return changed;
}
