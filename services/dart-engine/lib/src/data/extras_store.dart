import 'package:chestlist_dart/chestlist_dart.dart';

import '../config.dart';
import '../security/crypto.dart';
import 'photos.dart';
import 'store.dart';

typedef Letter = ({int year, String body, String writtenOn, String opensOn});

/// Achievements, cravings and letters to future me. No person may reach these
/// tables (a sealed letter must stay sealed), so the server key is used and
/// every query names the owner. Photos go out as the signed-in person.
class ExtrasStore extends Store {
  ExtrasStore(
    super.db,
    super.userId,
    super.now,
    ServerConfig config, {
    required this.photos,
  }) : _key = config.diaryEncryptionKey;

  final Photos photos;
  final String _key;

  // Achievements -----------------------------------------------------------------

  Future<List<Json>> achievements() async => _withPhotos(
        await db.selectAll('achievements', mine,
            order: 'achieved_on.desc,created_at.desc,id.desc'),
      );

  Future<Json> addAchievement(Json input) async => _achievement(
        await db.insert('achievements',
            <String, Object?>{'user_id': userId, ..._columns(input)}),
        null,
      );

  Future<Json?> changeAchievement(String id, Json input) async =>
      _one(await change('achievements', id, _columns(input)));

  Future<bool> deleteAchievement(String id) async {
    final before =
        await db.find('achievements', owned(id), columns: 'proof_photo_key');
    final deleted = await remove('achievements', id);
    await photos.remove(<String>[
      if (before?.filled('proof_photo_key') case final String key) key,
    ]);
    return deleted;
  }

  /// Shows an uploaded photo, or none, and removes the one before.
  Future<Json?> setProofPhoto(String id, String? key) async {
    final before =
        await db.find('achievements', owned(id), columns: 'proof_photo_key');
    if (before == null) return null;
    final saved = await _one(
      await change('achievements', id, <String, Object?>{
        'proof_photo_key': key,
        'updated_at': nowIso,
      }),
    );
    final old = before.filled('proof_photo_key');
    if (old != null && old != key) await photos.remove(<String>[old]);
    return saved;
  }

  Json _columns(Json input) => <String, Object?>{
        'title': input['title'],
        'kind': input['kind'],
        'achieved_on': input['achievedOn'],
        'proof_url': input['proofUrl'],
        'note_ciphertext': input.filled('note') == null
            ? null
            : encryptText(input.text('note'), _key),
        'updated_at': nowIso,
      };

  Future<Json?> _one(Json? row) async =>
      row == null ? null : (await _withPhotos(<Json>[row])).single;

  Future<List<Json>> _withPhotos(List<Json> rows) async {
    final links = await photos.links(<String>[
      for (final row in rows)
        if (row.filled('proof_photo_key') case final String key) key,
    ]);
    return <Json>[
      for (final row in rows) _achievement(row, links[row['proof_photo_key']]),
    ];
  }

  Json _achievement(Json row, String? photoUrl) => <String, Object?>{
        'id': '${row['id']}',
        'title': row['title'],
        'kind': row['kind'],
        'achievedOn': '${row['achieved_on']}',
        'proofUrl': row['proof_url'],
        'proofPhotoUrl': photoUrl,
        'note': openText(row.textOrNull('note_ciphertext'), _key) ?? '',
        'createdAt': '${row['created_at']}',
      };

  // Cravings ---------------------------------------------------------------------

  Future<List<Json>> cravings() async => (await db.selectAll('cravings', mine,
          order: 'wanted_on.desc,created_at.desc,id.desc'))
      .map(_craving)
      .toList();

  /// The price column holds pesos.
  Future<Json> addCraving(String item, num price, String wantedOn) async =>
      _craving(await db.insert('cravings', <String, Object?>{
        'user_id': userId,
        'item': item,
        'price': price,
        'wanted_on': wantedOn,
      }));

  Future<Json?> decideCraving(
      String id, String status, String? decidedOn) async {
    final row = await change('cravings', id, <String, Object?>{
      'status': status,
      'decided_on': decidedOn,
      'updated_at': nowIso,
    });
    return row == null ? null : _craving(row);
  }

  Future<bool> deleteCraving(String id) => remove('cravings', id);

  Json _craving(Json row) => <String, Object?>{
        'id': '${row['id']}',
        'item': row['item'],
        'price': row.numOrNull('price') ?? 0,
        'wantedOn': '${row['wanted_on']}',
        'status': row['status'],
        'decidedOn': row['decided_on'],
        'createdAt': '${row['created_at']}',
      };

  // Letters ----------------------------------------------------------------------

  /// Throws when a letter cannot be read, so it never looks unwritten.
  Future<List<Letter>> letters({int? year}) async => <Letter>[
        for (final row in await db.select(
          'future_letters',
          <String, Object>{...mine, if (year != null) 'year': year},
          order: 'year.asc',
        ))
          (
            year: row.whole('year'),
            body: decryptText(row.text('body_ciphertext'), _key),
            writtenOn: row.text('written_on'),
            opensOn: row.text('opens_on'),
          ),
      ];

  Future<void> saveLetter(Letter letter) => db.upsert(
        'future_letters',
        <String, Object?>{
          'user_id': userId,
          'year': letter.year,
          'body_ciphertext': encryptText(letter.body, _key),
          'written_on': letter.writtenOn,
          'opens_on': letter.opensOn,
          'updated_at': nowIso,
        },
        onConflict: 'user_id,year',
      );
}
