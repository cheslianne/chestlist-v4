import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/companion_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';

const Map<String, ({int stars, String label})> _milestones =
    <String, ({int stars, String label})>{
  'habit_bloom': (stars: habitBloomStars, label: 'Daily Habit Tree Full Bloom'),
  'sunday_reset': (stars: sundayResetStars, label: 'Sunday Reset Completed'),
  'savings_deposit': (
    stars: savingsDepositStars,
    label: 'Alkansya Savings Deposit'
  ),
};

/// Where an item of each slot is worn.
const Map<String, String> _wornAs = <String, String>{
  'hat': 'equippedHat',
  'accessory': 'equippedAccessory',
  'aura': 'equippedAura',
};

CompanionStore _store(Call c) =>
    CompanionStore(c.db, c.userId, c.now, c.serverDb);

Future<Json> _dashboard(Call c) async {
  final store = _store(c);
  final (companion, rewards, unlocked) =
      await (store.profile(), store.rewards(), store.unlockedItems()).wait;
  final stars = computeStarsFromLedger(rewards);
  final stage = resolveChestyStage(stars.lifetimeStars);
  return <String, Object?>{
    'todayStr': c.today,
    'companion': companion,
    'checkedInToday': companion['lastCheckinDate'] == c.today,
    'starsBalance': stars.starsBalance,
    'lifetimeStars': stars.lifetimeStars,
    'stageInfo': stage['current'],
    'progressToNextPct': stage['progressToNextPct'],
    'starsNeededForNext': stage['starsNeededForNext'],
    'unlockedItemIds': unlocked,
    'catalog': chestyClosetCatalog,
    'recentEvents': rewards.take(15).toList(),
  };
}

/// Chesty, Stars and the closet.
void addCompanionRoutes(ApiRoutes routes) {
  routes
    ..get(
      '',
      (c) async => ok(await _dashboard(c)),
      fail: const ApiError(
        500,
        'COMPANION_LOAD_ERROR',
        'Could not load Chesty right now.',
      ),
    )
    ..post(
      '/checkin',
      (c) async {
        final result = await _store(c).checkIn(c.today);
        return ok(<String, Object?>{
          'alreadyCheckedIn': result.already,
          'starsAwarded': result.stars,
          'dashboard': await _dashboard(c),
        });
      },
      fail: const ApiError(
        500,
        'COMPANION_CHECKIN_ERROR',
        'Could not complete your check-in with Chesty right now.',
      ),
    )
    ..post(
      '/reward',
      (c) async {
        final kind = c.body.text('kind');
        final (:stars, :label) = _milestones[kind]!;
        final added = await _store(c).addReward(
          kind: kind,
          stars: stars,
          label: label,
          dedupeKey: '$kind:${c.body.filled('date') ?? c.today}',
        );
        return ok(<String, Object?>{
          'awarded': added,
          'starsAwarded': added ? stars : 0,
          'dashboard': await _dashboard(c),
        });
      },
      body: Fields(<String, Rule>{
        'kind': OneOf(_milestones.keys.toList()),
        'date': dateText().optional,
      }),
      invalid: (
        code: 'INVALID_REWARD_EVENT',
        message: 'Invalid reward milestone.'
      ),
      fail: const ApiError(
        500,
        'COMPANION_REWARD_ERROR',
        'Could not record Chesty reward right now.',
      ),
    )
    ..patch(
      '/profile',
      (c) async {
        final store = _store(c);
        final unlocked = await store.unlockedItems();
        for (final MapEntry(key: slot, value: field) in _wornAs.entries) {
          final id = c.body[field];
          final allowed = id == null ||
              unlocked.contains(id) &&
                  chestyClosetCatalog
                      .any((i) => i['id'] == id && i['slot'] == slot);
          if (!allowed) {
            throw const ApiError(
              403,
              'CLOSET_ITEM_LOCKED',
              'Unlock this Closet item with Stars first before equipping it.',
            );
          }
        }
        await store.saveProfile(c.body);
        return ok(<String, Object?>{'dashboard': await _dashboard(c)});
      },
      body: Fields(<String, Rule>{
        'name': const Text(trim: true, min: 1, max: 32).optional,
        for (final field in _wornAs.values) field: const Text(max: 40).nullish,
      }),
      invalid: (
        code: 'INVALID_COMPANION_UPDATE',
        message: 'Check Chesty’s name (1–32 characters) or chosen accessory.',
      ),
      fail: const ApiError(
        500,
        'COMPANION_UPDATE_ERROR',
        'Could not update Chesty right now.',
      ),
    )
    ..post(
      '/closet/<itemId>/unlock',
      (c) async {
        final id = c.param('itemId');
        final item =
            chestyClosetCatalog.where((i) => i['id'] == id).firstOrNull;
        if (item == null) {
          throw const ApiError(
            404,
            'CLOSET_ITEM_NOT_FOUND',
            'Closet item not found.',
          );
        }
        final store = _store(c);
        if ((await store.unlockedItems()).contains(id)) {
          return ok(<String, Object?>{
            'alreadyUnlocked': true,
            'dashboard': await _dashboard(c),
          });
        }
        final cost = item.whole('costStars');
        final balance =
            computeStarsFromLedger(await store.rewards()).starsBalance;
        if (balance < cost) {
          throw ApiError(
            409,
            'INSUFFICIENT_STARS',
            'You need ${cost - balance} more Stars to unlock ${item['label']}.',
          );
        }
        if (cost > 0) {
          await store.addReward(
            kind: 'closet_unlock',
            stars: -cost,
            label: 'Unlocked ${item['label']}',
            dedupeKey: 'closet_unlock:$id',
          );
        }
        await store.unlock(id);
        await store.saveProfile(<String, Object?>{_wornAs[item['slot']]!: id});
        return ok(
          <String, Object?>{
            'alreadyUnlocked': false,
            'dashboard': await _dashboard(c),
          },
          status: 201,
        );
      },
      fail: const ApiError(
        500,
        'CLOSET_UNLOCK_ERROR',
        'Could not unlock that Closet item right now.',
      ),
    );
}
