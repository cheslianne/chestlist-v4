library;

import 'dart:math' as math;

import 'js_compat.dart';

/// Personal expense-category learning: saved rules, then votes from similar
/// past expenses. No model training and no I/O.

const Set<String> _stopwords = <String>{
  'a', 'an', 'and', 'at', 'for', 'from', 'in', 'of', 'on', 'the', 'to',
  'with', //
  'sa', 'ng', 'nang', 'para', 'pa', 'na', 'si', 'ni', 'ko', 'mo', 'yung',
  'ung', //
  'php', 'pesos', 'peso',
};
const int _dayMs = 86400000;
const int _historyHalfLifeDays = 180;
const double _minHistorySimilarity = 0.5;

const Map<String, String> _composed = <String, String>{
  'a\u0300': 'à', 'a\u0301': 'á', 'a\u0302': 'â', 'a\u0303': 'ã',
  'a\u0308': 'ä', //
  'e\u0300': 'è', 'e\u0301': 'é', 'e\u0302': 'ê', 'e\u0308': 'ë', //
  'i\u0300': 'ì', 'i\u0301': 'í', 'i\u0302': 'î', 'i\u0308': 'ï', //
  'o\u0300': 'ò', 'o\u0301': 'ó', 'o\u0302': 'ô', 'o\u0303': 'õ',
  'o\u0308': 'ö', //
  'u\u0300': 'ù', 'u\u0301': 'ú', 'u\u0302': 'û', 'u\u0308': 'ü', //
  'n\u0303': 'ñ', 'c\u0327': 'ç',
};

/// The part of Unicode NFKC that real titles need: accents typed as separate
/// marks and full-width letters. Dart has no built-in normalizer.
String _foldCompatible(String text) => text
    .replaceAllMapped(
      RegExp('[aeiounc][\u0300-\u0303\u0308\u0327]'),
      (m) => _composed[m[0]!] ?? m[0]!,
    )
    .replaceAllMapped(
      RegExp('[\uFF01-\uFF5E]'),
      (m) => String.fromCharCode(m[0]!.codeUnitAt(0) - 0xFEE0),
    );

/// Lowercases and strips punctuation, amounts and currency signs.
String normalizeLearningText(String? text) => collapseSpaces(
      _foldCompatible((text ?? '').toLowerCase())
          .replaceAll(RegExp(r'[₱$]'), ' ')
          .replaceAll(RegExp(r'[^\p{L}\p{N}\s]', unicode: true), ' ')
          .replaceAll(RegExp(r'\b\d+(?:\s*(?:pcs|pc|x))?\b'), ' '),
    );

List<String> tokenizeLearningText(String? text) => normalizeLearningText(text)
    .split(' ')
    .where((t) => t.length >= 2 && !_stopwords.contains(t))
    .toList();

bool _containsPhrase(List<String> haystack, List<String> needle) {
  if (needle.isEmpty) return false;
  for (var start = 0; start + needle.length <= haystack.length; start++) {
    var matches = true;
    for (var i = 0; i < needle.length && matches; i++) {
      matches = haystack[start + i] == needle[i];
    }
    if (matches) return true;
  }
  return false;
}

/// Matches saved correction [rules] (`keyword`, `categoryId`, `subcategoryId`).
/// An exact match wins, then the longest rule phrase found in the title.
Json? matchLearnedRule({
  required String description,
  String? merchant,
  required Iterable<Json> rules,
}) {
  final title = normalizeLearningText(description);
  final shop = normalizeLearningText(merchant);
  if (title.isEmpty && shop.isEmpty) return null;

  Json prediction(Json rule, {required bool exact}) => <String, Object?>{
        'categoryId': rule['categoryId'],
        'subcategoryId': rule['subcategoryId'],
        'confidence': exact ? 1 : 0.93,
        'subcategoryConfidence':
            rule.filled('subcategoryId') == null ? 0 : (exact ? 1 : 0.9),
        'evidenceCount': 1,
        'kind': exact ? 'rule_exact' : 'rule_phrase',
      };

  for (final rule in rules) {
    final keyword = normalizeLearningText(rule.textOrNull('keyword'));
    if (keyword.isNotEmpty && (keyword == title || keyword == shop)) {
      return prediction(rule, exact: true);
    }
  }

  final titleTokens = tokenizeLearningText(description);
  final shopTokens = tokenizeLearningText(merchant);
  Json? best;
  var bestSize = 0;
  for (final rule in rules) {
    final tokens = tokenizeLearningText(rule.textOrNull('keyword'));
    if (tokens.isEmpty || (tokens.length == 1 && tokens[0].length < 4)) {
      continue;
    }
    // A one-word rule counts only as the leading word, so "load" can't claim
    // "beep card load".
    final hit = tokens.length == 1
        ? titleTokens.firstOrNull == tokens[0] ||
            shopTokens.firstOrNull == tokens[0]
        : _containsPhrase(titleTokens, tokens) ||
            _containsPhrase(shopTokens, tokens);
    if (hit && tokens.length > bestSize) {
      best = rule;
      bestSize = tokens.length;
    }
  }
  return best == null ? null : prediction(best, exact: false);
}

/// 0 to 1 similarity between a new expense and a [past] one.
double expenseSimilarity({
  required String description,
  String? merchant,
  required Json past,
}) {
  final title = normalizeLearningText(description);
  final shop = normalizeLearningText(merchant);
  final pastTitle = normalizeLearningText(past.textOrNull('title'));
  final pastShop = normalizeLearningText(past.textOrNull('merchant'));
  if (title.isNotEmpty && (title == pastTitle || title == pastShop)) return 1;
  if (shop.isNotEmpty && (shop == pastShop || shop == pastTitle)) return 0.95;

  final titleTokens = tokenizeLearningText(description);
  final pastTokens = tokenizeLearningText(past.textOrNull('title'));
  final a = <String>{...titleTokens, ...tokenizeLearningText(merchant)};
  final b = <String>{
    ...pastTokens,
    ...tokenizeLearningText(past.textOrNull('merchant')),
  };
  if (a.isEmpty || b.isEmpty) return 0;
  final shared = a.intersection(b).length;
  final jaccard = shared / (a.length + b.length - shared);
  final lead = titleTokens.firstOrNull;
  final sameBrand =
      lead != null && lead.length >= 4 && lead == pastTokens.firstOrNull;
  return math.max(jaccard, sameBrand ? 0.6 : 0);
}

/// Lets past expenses vote. Null when the evidence is not clear enough.
Json? predictFromHistory({
  required String description,
  String? merchant,
  required Iterable<Json> history,
  required int nowMs,
}) {
  final weights = <String, double>{};
  final counts = <String, int>{};
  final subWeights = <String, Map<String, double>>{};
  var total = 0.0;
  String? confirmedMatch;

  for (final past in history) {
    final category = past.filled('categoryId');
    if (category == null) continue;
    final similarity = expenseSimilarity(
      description: description,
      merchant: merchant,
      past: past,
    );
    if (similarity < _minHistorySimilarity) continue;
    final confirmed = past.flag('confirmed');
    final ageDays =
        math.max(0, (nowMs - (past.numOrNull('createdAt') ?? 0)) / _dayMs);
    final recency =
        math.max(0.25, math.pow(0.5, ageDays / _historyHalfLifeDays));
    final weight = similarity * (confirmed ? 2 : 1) * recency;
    total += weight;
    weights.update(category, (w) => w + weight, ifAbsent: () => weight);
    counts.update(category, (n) => n + 1, ifAbsent: () => 1);
    if (similarity >= 0.95 && confirmed) confirmedMatch = category;
    subWeights.putIfAbsent(category, () => <String, double>{}).update(
          past.textOrNull('subcategoryId') ?? '__none__',
          (w) => w + weight,
          ifAbsent: () => weight,
        );
  }
  if (total == 0) return null;

  (String, double) heaviest(Map<String, double> votes) {
    var winner = ('', 0.0);
    votes.forEach((key, weight) {
      if (weight > winner.$2) winner = (key, weight);
    });
    return winner;
  }

  final (category, weight) = heaviest(weights);
  final share = weight / total;
  if (share < 0.7 || (weight < 1.5 && confirmedMatch != category)) return null;

  final (sub, subWeight) = heaviest(subWeights[category]!);
  final subShare = subWeight / weight;
  final subcategory = sub != '__none__' && subShare >= 0.6 ? sub : null;
  final strength = math.min(1, weight / 3);
  return <String, Object?>{
    'categoryId': category,
    'subcategoryId': subcategory,
    'confidence': math.min(0.97, 0.62 + 0.35 * share * strength),
    'subcategoryConfidence': subcategory == null
        ? 0
        : math.min(0.95, 0.55 + 0.4 * subShare * strength),
    'evidenceCount': counts[category],
    'kind': 'history',
  };
}

/// The past expenses most useful as personal examples: similar ones first, then
/// recent corrections. [resolveKeys] turns ids into category keys.
List<Json> selectFewShotExamples({
  required String description,
  String? merchant,
  required Iterable<Json> history,
  required ({String categoryKey, String? subcategoryKey})? Function(
    String categoryId,
    String? subcategoryId,
  ) resolveKeys,
  int limit = 8,
}) {
  final scored = <(Json, double)>[
    for (final past in history)
      if (past.filled('categoryId') != null &&
          normalizeLearningText(past.textOrNull('title')).isNotEmpty)
        (
          past,
          expenseSimilarity(
            description: description,
            merchant: merchant,
            past: past,
          )
        ),
  ];
  int newest((Json, double) a, (Json, double) b) =>
      (b.$1.numOrNull('createdAt') ?? 0)
          .compareTo(a.$1.numOrNull('createdAt') ?? 0);
  final ordered = <(Json, double)>[
    ...stableSorted(scored.where((s) => s.$2 >= 0.2), (a, b) {
      final order = b.$2.compareTo(a.$2);
      return order != 0 ? order : newest(a, b);
    }),
    ...stableSorted(
        scored.where((s) => s.$1.flag('confirmed') && s.$2 < 0.2), newest),
  ];

  final examples = <Json>[];
  final seen = <String>{};
  for (final (past, _) in ordered) {
    if (examples.length >= limit) break;
    final title = normalizeLearningText(past.text('title'));
    if (seen.contains(title)) continue;
    final keys =
        resolveKeys(past.text('categoryId'), past.textOrNull('subcategoryId'));
    if (keys == null) continue;
    seen.add(title);
    examples.add(<String, Object?>{
      'description': takeChars(past.text('title').trim(), 80),
      'categoryKey': keys.categoryKey,
      'subcategoryKey': keys.subcategoryKey,
    });
  }
  return examples;
}
