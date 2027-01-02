library;

import 'js_compat.dart';

/// Shared activity categories (ADR-048) and their soft colours (ADR-084).

const List<String> categoryColors = <String>[
  'clay',
  'sage',
  'sky',
  'butter',
  'stone'
];
const int categoryNameMax = 40;

/// Name, colour and life area of the categories every account starts with.
const List<(String, String, String?)> defaultActivityCategories =
    <(String, String, String?)>[
  ('General', 'stone', null),
  ('Meals', 'clay', 'health'),
  ('School Activity', 'clay', 'career'),
  ('Study', 'clay', 'growth'),
  ('Work', 'stone', 'career'),
  ('Skincare', 'butter', 'health'),
  ('Walk', 'sage', 'health'),
  ('Workout', 'sage', 'health'),
  ('Reading', 'sky', 'growth'),
  ('Church', 'butter', 'growth'),
  ('Chores', 'stone', 'home'),
  ('Errands', 'stone', 'home'),
  ('Self-care', 'butter', 'health'),
  ('Family & friends', 'sky', 'relationships'),
  ('Money', 'sage', 'finances'),
];

/// Trims, collapses spaces and caps the length; empty becomes null.
String? normalizeCategoryName(String? raw) {
  final name = takeChars(collapseSpaces(raw ?? ''), categoryNameMax);
  return name.isEmpty ? null : name;
}

bool isCategoryColor(Object? value) => categoryColors.contains(value);

const Map<String, String> _hueByCategory = <String, String>{
  'meals': 'coral',
  'school activity': 'lilac',
  'study': 'lilac',
  'work': 'denim',
  'skincare': 'peony',
  'walk': 'olive',
  'workout': 'rose',
  'reading': 'mint',
  'church': 'butter',
  'chores': 'cocoa',
  'errands': 'sky',
  'self-care': 'orchid',
  'family & friends': 'tangerine',
  'money': 'sage',
};

/// The first match wins, so "Clean dishes and fix bookshelf" is a chore.
final List<(RegExp, String)> _hueByWords = <(String, String)>[
  (r'\b(clean|chores?|laundry|dishes|tidy)', 'cocoa'),
  (r'\b(breakfast|lunch|dinner|merienda|meals?|eat|snacks?|cook)', 'coral'),
  (r'\b(study|school|class|exams?|thesis|capstone|homework)\b', 'lilac'),
  (r'\b(walk|jog)', 'olive'),
  (r'\b(workout|gym|exercise|stretch|yoga)', 'rose'),
  (r'\b(nap|sleep|rest|bath|shower)\b', 'orchid'),
  (r'\b(budget|allowance|pay|bills?|bank|savings?)\b', 'sage'),
  (r'\b(church|pray|mass)\b', 'butter'),
  (r'\b(errands?|grocer\w*|buy|commute)\b', 'sky'),
  (r'\b(read|reading|books?)\b', 'mint'),
  (r'\b(family|friends?)\b', 'tangerine'),
].map((e) => (RegExp(e.$1, caseSensitive: false), e.$2)).toList();

String? _hueFromWords(String text) {
  for (final (pattern, hue) in _hueByWords) {
    if (pattern.hasMatch(text)) return hue;
  }
  return null;
}

/// The chosen category decides; a general or custom one is read from its words.
String activityHue(String? category, [String title = '']) {
  final name = (category ?? '').trim();
  return _hueByCategory[name.toLowerCase()] ??
      _hueFromWords(name) ??
      _hueFromWords(title) ??
      'stone';
}

String activityColor(String? category, [String title = '']) =>
    'var(--hue-${activityHue(category, title)})';
