library;

import 'js_compat.dart';
import 'links.dart';

/// Library, Learning and Bucket list (ADR-064).

const List<String> bookStatuses = <String>[
  'reading',
  'want',
  'finished',
  'dropped',
];
const List<String> courseStatuses = <String>[
  'in_progress',
  'planned',
  'paused',
  'done',
];
const List<String> bucketCategories = <String>[
  'travel',
  'experience',
  'learn',
  'create',
  'give',
  'other',
];
const int maxPages = 5000;

/// A page inside the book: 0 up to its page count, or the cap when unknown.
int clampPage(num page, int? totalPages) =>
    page.isFinite ? jsRound(page).clamp(0, totalPages ?? maxPages) : 0;

/// Accepts only https links, so a course link cannot run code.
String? normalizeCourseUrl(String? raw) {
  final link = (raw ?? '').trim();
  return link.isEmpty || link.length > 500 ? null : normalizeHttpsUrl(link);
}
