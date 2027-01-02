library;

import 'js_compat.dart';

/// Suggested routine steps (ADR-063).

const int defaultReadingPages = 10;
const int maxReadingPages = 200;

/// `morning`, `night`, or null for a routine of her own.
String? routineKindOf({required String name, required String icon}) {
  final lower = name.toLowerCase();
  if (lower.contains('morning') || icon == 'sun') return 'morning';
  if (lower.contains('night') || lower.contains('evening') || icon == 'moon') {
    return 'night';
  }
  return null;
}

String readingStep(int pages) {
  final count =
      (pages == 0 ? defaultReadingPages : pages).clamp(1, maxReadingPages);
  return 'Read a book: $count page${count == 1 ? '' : 's'}';
}

List<String> suggestedRoutineSteps(String kind,
        [int pages = defaultReadingPages]) =>
    kind == 'morning'
        ? const <String>[
            'Drink a glass of water',
            'Walk at 4 AM',
            'Take my vitamins',
            'Morning skincare: cleanser, moisturizer, sunscreen',
            'Study',
            'Set my Top 3 for today',
          ]
        : <String>[
            "Log today's expenses",
            'Pack my bag for tomorrow',
            'Night skincare',
            readingStep(pages),
            'Phone away',
            'Night check-in',
          ];

/// Suggested steps she doesn't have yet; any "Read a book" step counts.
List<String> missingSuggestedSteps(
  String kind,
  Iterable<String> existing, [
  int pages = defaultReadingPages,
]) {
  final have = existing.map((t) => collapseSpaces(t).toLowerCase()).toSet();
  final hasReading = have.any((t) => t.startsWith('read a book'));
  return suggestedRoutineSteps(kind, pages)
      .where((step) => step.startsWith('Read a book')
          ? !hasReading
          : !have.contains(collapseSpaces(step).toLowerCase()))
      .toList();
}
