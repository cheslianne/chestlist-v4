library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Chesty, the append-only Stars ledger and the Closet (R-32 to R-34).

const int dailyCheckinStars = 5;
const int habitBloomStars = 10;
const int sundayResetStars = 15;
const int savingsDepositStars = 5;

const List<Json> chestyStages = <Json>[
  <String, Object?>{
    'stage': 1,
    'name': 'Pebble Sprout',
    'minLifetimeStars': 0,
    'nextStageStars': 40,
    'caption': 'Just getting cozy — every calm check-in helps Chesty grow.',
  },
  <String, Object?>{
    'stage': 2,
    'name': 'Cozy Chestnut',
    'minLifetimeStars': 40,
    'nextStageStars': 120,
    'caption': 'Warming up with steady days and gentle rhythms.',
  },
  <String, Object?>{
    'stage': 3,
    'name': 'Lantern Keeper',
    'minLifetimeStars': 120,
    'nextStageStars': 260,
    'caption': 'Holding a calm light for your study blocks and savings jars.',
  },
  <String, Object?>{
    'stage': 4,
    'name': 'Starlight Chest',
    'minLifetimeStars': 260,
    'nextStageStars': 500,
    'caption': 'Glowing quietly with weeks of mindful consistency.',
  },
  <String, Object?>{
    'stage': 5,
    'name': 'Golden Hearth',
    'minLifetimeStars': 500,
    'nextStageStars': null,
    'caption':
        'Full warmth reached — thank you for taking gentle care of yourself.',
  },
];

Json _closetItem(String id, String label, String description, int costStars) =>
    <String, Object?>{
      'id': id,
      'slot': id.startsWith('hat')
          ? 'hat'
          : id.startsWith('acc')
              ? 'accessory'
              : 'aura',
      'label': label,
      'description': description,
      'costStars': costStars,
    };

final List<Json> chestyClosetCatalog = <Json>[
  _closetItem('hat-beret', 'Terracotta Beret',
      'A warm matte artist beret for calm mornings.', 0),
  _closetItem('hat-sprout', 'Leaf Sprout',
      'A little green sprout cheering your daily habits.', 25),
  _closetItem('hat-sakura', 'Sakura Bow', 'Soft cherry blossom ribbon.', 45),
  _closetItem('hat-crown', 'Golden Crown',
      'Tiny celebration crown for steady streaks.', 80),
  _closetItem('acc-glasses', 'Study Glasses',
      'Round warm espresso reading frames.', 20),
  _closetItem('acc-scarf', 'Cozy Scarf',
      'Knitted sage scarf for rainy afternoons.', 35),
  _closetItem(
      'acc-coffee', 'Iced Coffee', 'A tiny desk latte beside Chesty.', 50),
  _closetItem('aura-warm', 'Warm Hearth',
      'Soft terracotta morning glow behind Chesty.', 15),
  _closetItem('aura-stars', 'Starlight Dust',
      'Gentle twinkling stars around Chesty.', 60),
];

/// Spendable balance and lifetime total, always from the ledger (R-33).
({int starsBalance, int lifetimeStars}) computeStarsFromLedger(
    Iterable<Json> events) {
  var balance = 0;
  var lifetime = 0;
  for (final event in events) {
    final delta = event.whole('deltaStars');
    balance += delta;
    if (delta > 0) lifetime += delta;
  }
  return (starsBalance: math.max(0, balance), lifetimeStars: lifetime);
}

/// The stage for lifetime stars. Spending never lowers it.
Json resolveChestyStage(int lifetimeStars) {
  final stars = math.max(0, lifetimeStars);
  final current =
      chestyStages.lastWhere((s) => stars >= s.whole('minLifetimeStars'));
  final next = current.numOrNull('nextStageStars')?.toInt();
  final from = current.whole('minLifetimeStars');
  return <String, Object?>{
    'current': current,
    'progressToNextPct': next == null
        ? 100
        : jsRound((stars - from) / (next - from) * 100).clamp(0, 100),
    'starsNeededForNext': next == null ? 0 : math.max(0, next - stars),
  };
}

/// The streak after checking in on [todayStr]; a second check-in changes nothing.
Json computeNextCheckinStreak({
  required String todayStr,
  required String? lastCheckinDate,
  required int currentStreak,
  required int bestStreak,
}) {
  final already = lastCheckinDate == todayStr;
  final streak = already
      ? currentStreak
      : lastCheckinDate == addCalendarDays(todayStr, -1)
          ? currentStreak + 1
          : 1;
  return <String, Object?>{
    'alreadyCheckedInToday': already,
    'currentStreak': streak,
    'bestStreak': already ? bestStreak : math.max(bestStreak, streak),
    'lastCheckinDate': todayStr,
  };
}
