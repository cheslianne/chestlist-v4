import 'package:chestlist_dart/chestlist_dart.dart';

import 'store.dart';
import 'supabase.dart';

const Map<String, String> _profileColumns = <String, String>{
  'name': 'name',
  'currentStreak': 'current_streak',
  'bestStreak': 'best_streak',
  'lastCheckinDate': 'last_checkin_date',
  'equippedHat': 'equipped_hat',
  'equippedAccessory': 'equipped_accessory',
  'equippedAura': 'equipped_aura',
};

/// Chesty, the Stars ledger and the closet.
///
/// Reads are made as the user. Stars and closet items are written by the
/// server, because the database lets nobody give themself Stars.
class CompanionStore extends Store {
  const CompanionStore(super.db, super.userId, super.now, this._serverDb);

  final Db _serverDb;

  Future<Json> profile() async {
    final row = await db.find('companion', mine);
    return row == null
        ? const <String, Object?>{
            'name': 'Chesty',
            'currentStreak': 0,
            'bestStreak': 0,
            'lastCheckinDate': null,
            'equippedHat': 'hat-beret',
            'equippedAccessory': null,
            'equippedAura': null,
          }
        : <String, Object?>{
            'name': row.filled('name') ?? 'Chesty',
            'currentStreak': row.whole('current_streak'),
            'bestStreak': row.whole('best_streak'),
            'lastCheckinDate': row.filled('last_checkin_date'),
            'equippedHat': row.filled('equipped_hat'),
            'equippedAccessory': row.filled('equipped_accessory'),
            'equippedAura': row.filled('equipped_aura'),
          };
  }

  Future<void> saveProfile(Json patch) async => db.upsert(
        'companion',
        <String, Object?>{
          'user_id': userId,
          ...toColumns(
            <String, Object?>{...await profile(), ...patch},
            _profileColumns,
          ),
          'updated_at': nowIso,
        },
        onConflict: 'user_id',
      );

  /// Newest first, all of them: the balance is their sum.
  Future<List<Json>> rewards() async => <Json>[
        for (final row in await db.selectAll(
          'reward_events',
          mine,
          order: 'created_at.desc,id.desc',
        ))
          <String, Object?>{
            'id': '${row['id']}',
            'kind': row['kind'],
            'deltaStars': row.whole('delta_stars'),
            'label': '${row['label']}',
            'dedupeKey': row.filled('dedupe_key'),
            'createdAt': '${row['created_at']}',
          },
      ];

  /// Adds Stars once per [dedupeKey]; false when they were given before.
  Future<bool> addReward({
    required String kind,
    required int stars,
    required String label,
    required String dedupeKey,
  }) async {
    final given = await db.find(
      'reward_events',
      <String, Object>{...mine, 'dedupe_key': dedupeKey},
      columns: 'id',
    );
    if (given != null) return false;
    try {
      await _serverDb.insert('reward_events', <String, Object?>{
        'user_id': userId,
        'kind': kind,
        'delta_stars': stars,
        'label': label,
        'dedupe_key': dedupeKey,
      });
      return true;
    } on DbError catch (error) {
      // Another request gave them a moment ago.
      if (error.isDuplicate) return false;
      rethrow;
    }
  }

  /// The free items, then the ones unlocked with Stars.
  Future<List<String>> unlockedItems() async => <String>{
        for (final item in chestyClosetCatalog)
          if (item.whole('costStars') == 0) item.text('id'),
        for (final row
            in await db.select('user_inventory', mine, columns: 'item_id'))
          '${row['item_id']}',
      }.toList();

  Future<void> unlock(String itemId) => _serverDb.upsertAll(
        'user_inventory',
        <Json>[
          <String, Object?>{'user_id': userId, 'item_id': itemId},
        ],
        onConflict: 'user_id,item_id',
        keepExisting: true,
      );

  /// The calm daily check-in: Stars and the streak, once per Manila day. Shared
  /// by Chesty's card and the night check-in (ADR-030).
  Future<({bool already, int stars})> checkIn(String today) async {
    final current = await profile();
    final streak = computeNextCheckinStreak(
      todayStr: today,
      lastCheckinDate: current.textOrNull('lastCheckinDate'),
      currentStreak: current.whole('currentStreak'),
      bestStreak: current.whole('bestStreak'),
    );
    if (streak.flag('alreadyCheckedInToday')) return (already: true, stars: 0);
    final added = await addReward(
      kind: 'daily_checkin',
      stars: dailyCheckinStars,
      label: 'Daily calm check-in ($today)',
      dedupeKey: 'daily_checkin:$today',
    );
    await saveProfile(<String, Object?>{
      for (final key in const <String>[
        'currentStreak',
        'bestStreak',
        'lastCheckinDate'
      ])
        key: streak[key],
    });
    return (already: false, stars: added ? dailyCheckinStars : 0);
  }
}
