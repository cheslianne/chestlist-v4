library;

import 'js_compat.dart';
import 'links.dart';

/// Achievements (ADR-031) and the letter to future me (ADR-032).

const List<String> achievementKinds = <String>[
  'certificate',
  'course',
  'milestone',
  'award',
  'other',
];

const int maxAchievementTitle = 120;
const int maxAchievementNote = 500;
const int maxProofUrl = 500;
const int maxCravingItem = 120;
const int maxCravingPrice = 10000000;
const int maxLetterLength = 5000;

/// The proof link, null when there is none, or `invalid`.
String? normalizeProofUrl(String? raw) {
  if (raw == null || raw.trim().isEmpty) return null;
  final url = normalizeHttpsUrl(raw, allowLogin: false);
  return url == null ? 'invalid' : takeChars(url, maxProofUrl);
}

/// Letters open on December 1 of their year, with Wrapped.
String letterOpensOn(int year) => '$year-12-01';

/// A letter can be written for this year, or from December for next year.
/// Once it is open it is a keepsake.
bool canWriteLetterFor(int year, String today) {
  final thisYear = int.parse(today.substring(0, 4));
  if (today.compareTo(letterOpensOn(year)) >= 0) return false;
  return year == thisYear ||
      (year == thisYear + 1 && today.substring(5, 7) == '12');
}

int countWords(String text) {
  final trimmed = text.trim();
  return trimmed.isEmpty ? 0 : trimmed.split(RegExp(r'\s+')).length;
}
