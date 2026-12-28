library;

/// Filipino-context deterministic expense categorizer (zero network latency).
/// Shared by `services/dart-engine` and the 2027 Flutter companion app.
class ExpenseCategoryMatch {
  const ExpenseCategoryMatch({
    required this.category,
    required this.subcategory,
    required this.confidence,
    required this.matchedKeyword,
  });

  final String category;
  final String subcategory;
  final double confidence;
  final String? matchedKeyword;

  Map<String, Object?> toJson() => <String, Object?>{
        'category': category,
        'subcategory': subcategory,
        'confidence': confidence,
        'matchedKeyword': matchedKeyword,
      };
}

class _CategoryRule {
  const _CategoryRule(this.category, this.subcategory, this.keywords);

  final String category;
  final String subcategory;
  final List<String> keywords;
}

const List<_CategoryRule> _kPhilippineExpenseRules = <_CategoryRule>[
  _CategoryRule('Food', 'Beverages', <String>[
    'milk tea',
    'milktea',
    'matcha',
    'coffee',
    'starbucks',
    'zus',
    'pickup coffee',
    'bo\'s',
    'latte',
    'espresso',
    'boba',
    'tea',
  ]),
  _CategoryRule('Food', 'Groceries', <String>[
    'groceries',
    'grocery',
    'palengke',
    'sm hypermarket',
    'puregold',
    'robinsons supermarket',
    'savemore',
    'oatmilk',
    'rice',
    'eggs',
    'produce',
  ]),
  _CategoryRule('Food', 'Meals & Cravings', <String>[
    'sisig',
    'jollibee',
    'mcdo',
    'mcdonalds',
    'mang inasal',
    'chowking',
    'kare kare',
    'sinigang',
    'silog',
    'tapsilog',
    'potato corner',
    'ramen',
    'samgyup',
    'lunch',
    'dinner',
    'breakfast',
    'merienda',
    'canteen',
    'grabfood',
    'foodpanda',
  ]),
  _CategoryRule('Transport', 'Commute', <String>[
    'jeep',
    'jeepney',
    'grab',
    'angkas',
    'joyride',
    'moveit',
    'move it',
    'mrt',
    'lrt',
    'beep card',
    'tricycle',
    'uv express',
    'bus',
    'fare',
    'commute',
    'gas',
    'parking',
  ]),
  _CategoryRule('Beauty', 'Skincare & Cosmetics', <String>[
    'watsons',
    'lip tint',
    'liptint',
    'sunscreen',
    'skincare',
    'cleanser',
    'moisturizer',
    'serum',
    'blush',
    'cosmetics',
    'makeup',
    'salon',
    'haircut',
    'nails',
  ]),
  _CategoryRule('Education', 'Study & Supplies', <String>[
    'photocopy',
    'printing',
    'binding',
    'tuition',
    'national book store',
    'nbs',
    'fully booked',
    'notebook',
    'pen',
    'highlighter',
    'textbook',
    'readings',
    'thesis',
    'course',
    'udemy',
  ]),
  _CategoryRule('Bills', 'Load & Utilities', <String>[
    'load',
    'globe',
    'smart',
    'dito',
    'gomo',
    'meralco',
    'maynilad',
    'manila water',
    'pldt',
    'converge',
    'wifi',
    'internet',
    'rent',
    'electricity',
    'paylater',
  ]),
  _CategoryRule('Health', 'Wellness & Pharmacy', <String>[
    'mercury drug',
    'southstar',
    'pharmacy',
    'vitamins',
    'medicine',
    'clinic',
    'dentist',
    'checkup',
    'gym',
    'pilates',
    'run',
  ]),
  _CategoryRule('Culture', 'Media & Leisure', <String>[
    'movie',
    'cinema',
    'spotify',
    'netflix',
    'concert',
    'museum',
    'photobooth',
    'bowling',
    'ticket',
    'book',
  ]),
];

ExpenseCategoryMatch classifyExpenseFilipino(String description) {
  final normalized = description.trim().toLowerCase();
  if (normalized.isEmpty) {
    return const ExpenseCategoryMatch(
      category: 'Food',
      subcategory: 'General',
      confidence: 0.25,
      matchedKeyword: null,
    );
  }

  for (final rule in _kPhilippineExpenseRules) {
    for (final keyword in rule.keywords) {
      if (normalized.contains(keyword)) {
        return ExpenseCategoryMatch(
          category: rule.category,
          subcategory: rule.subcategory,
          confidence: keyword.length >= 6 ? 0.94 : 0.86,
          matchedKeyword: keyword,
        );
      }
    }
  }

  return const ExpenseCategoryMatch(
    category: 'Food',
    subcategory: 'General',
    confidence: 0.35,
    matchedKeyword: null,
  );
}
