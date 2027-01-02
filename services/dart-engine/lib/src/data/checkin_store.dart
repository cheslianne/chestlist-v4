import 'package:chestlist_dart/chestlist_dart.dart';

import '../config.dart';
import '../http/json.dart';
import '../security/crypto.dart';
import 'store.dart';
import 'supabase.dart';

/// Morning and night check-ins (ADR-030). What the person writes is encrypted.
class CheckinStore extends Store {
  CheckinStore(super.db, super.userId, super.now, ServerConfig config)
      : _key = config.diaryEncryptionKey;

  final String _key;

  Future<Json?> checkin(String date) async {
    final row = await db
        .find('daily_checkins', <String, Object>{...mine, 'log_date': date});
    return row == null ? null : _read(row);
  }

  /// Oldest first.
  Future<List<Json>> checkins(String from, String to) async => (await db.select(
        'daily_checkins',
        <String, Object>{...mine, 'log_date': between(from, to)},
        order: 'log_date.asc',
      ))
          .map(_read)
          .toList();

  /// Joins the answers with the day's earlier ones.
  Future<Json> save(String date, Json? current, Json patch) async => _read(
        await db.upsert(
          'daily_checkins',
          _row(applyCheckinPatch(current ?? emptyCheckin(date), patch, nowIso)),
          onConflict: 'user_id,log_date',
        ),
      );

  Json _read(Json row) {
    Json words = const <String, Object?>{};
    try {
      final text = openText(row.filled('private_ciphertext'), _key);
      final saved = text == null ? null : decodeJson(text);
      if (saved is Json) words = saved;
    } on FormatException {
      // Unreadable text is left out; the rest of the day still shows.
    }
    return <String, Object?>{
      'logDate': '${row['log_date']}',
      'sleepQuality': row.numOrNull('sleep_quality'),
      'energy': row.numOrNull('energy'),
      'priorities': words.rows('priorities'),
      'emotions': row['emotions'] is List ? row['emotions'] : const <String>[],
      'criedCount': row.numOrNull('cried_count'),
      'positive': words['positive'] is String ? words['positive'] : '',
      'song': words['song'],
      'waterGlasses': row.numOrNull('water_glasses'),
      'screenTimeMinutes': row.numOrNull('screen_time_minutes'),
      'habits': <String, Object?>{
        'studied': row['habit_studied'],
        'prayed': row['habit_prayed'],
        'read': row['habit_read'],
      },
      'bookTitle': words['bookTitle'] is String ? words['bookTitle'] : '',
      'moments': <String, Object?>{
        'friends': row['moment_friends'],
        'newPlace': row['moment_new_place'],
        'fastFood': row['moment_fast_food'],
      },
      'morningDoneAt': row['morning_done_at'],
      'nightDoneAt': row['night_done_at'],
      'updatedAt': row['updated_at'],
    };
  }

  Json _row(Json day) {
    final habits = day['habits']! as Json;
    final moments = day['moments']! as Json;
    final priorities = day.rows('priorities');
    return <String, Object?>{
      'user_id': userId,
      'log_date': day['logDate'],
      'sleep_quality': day['sleepQuality'],
      'energy': day['energy'],
      'emotions': day['emotions'],
      'cried_count': day['criedCount'],
      'water_glasses': day['waterGlasses'],
      'screen_time_minutes': day['screenTimeMinutes'],
      'habit_studied': habits['studied'],
      'habit_prayed': habits['prayed'],
      'habit_read': habits['read'],
      'moment_friends': moments['friends'],
      'moment_new_place': moments['newPlace'],
      'moment_fast_food': moments['fastFood'],
      'priorities_total': priorities.length,
      'priorities_done': priorities.where((p) => p.flag('done')).length,
      'private_ciphertext': encryptText(
        encodeJson(<String, Object?>{
          for (final key in const <String>[
            'priorities',
            'positive',
            'song',
            'bookTitle'
          ])
            key: day[key],
        }),
        _key,
      ),
      'morning_done_at': day['morningDoneAt'],
      'night_done_at': day['nightDoneAt'],
      'updated_at': day['updatedAt'],
    };
  }
}
