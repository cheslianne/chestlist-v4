library;

/// Small helpers that keep Dart results identical to the TypeScript calculators
/// in `packages/domain` while both backends run side by side (ADR-090).

/// One JSON object, as it travels over HTTP and comes back from PostgREST.
typedef Json = Map<String, Object?>;

/// Rounds halves towards positive infinity, like JavaScript `Math.round`.
/// Dart's own `round()` sends -2.5 to -3; the API contract expects -2.
int jsRound(num value) {
  if (value is int) return value;
  final floor = value.floorToDouble();
  return (value - floor >= 0.5 ? floor + 1 : floor).toInt();
}

/// A copy of [items] sorted by [compare]. Equal items keep their order, which
/// `List.sort` does not promise.
List<T> stableSorted<T>(Iterable<T> items, int Function(T a, T b) compare) {
  final indexed = <(int, T)>[
    for (final (index, item) in items.indexed) (index, item),
  ];
  indexed.sort((a, b) {
    final order = compare(a.$2, b.$2);
    return order != 0 ? order : a.$1.compareTo(b.$1);
  });
  return <T>[for (final entry in indexed) entry.$2];
}

/// The first [max] UTF-16 units, without failing on shorter text.
String takeChars(String text, int max) =>
    text.length <= max ? text : text.substring(0, max);

/// Collapses every run of whitespace to one space and trims the ends.
String collapseSpaces(String text) =>
    text.replaceAll(RegExp(r'\s+'), ' ').trim();

String pad2(int value) => value.toString().padLeft(2, '0');

/// `1234567` as `1,234,567`.
String groupThousands(int value) => value.toString().replaceAllMapped(
      RegExp(r'\B(?=(\d{3})+(?!\d))'),
      (_) => ',',
    );

/// Reads a value the way JavaScript `Number()` does; text that is not a number
/// is NaN and null is 0. Check for a missing key first where that matters.
double jsNumber(Object? value) => switch (value) {
      null => 0,
      final num number => number.toDouble(),
      final bool flag => flag ? 1 : 0,
      final String text when text.trim().isEmpty => 0,
      final String text => double.tryParse(text.trim()) ?? double.nan,
      _ => double.nan,
    };

const String _accented = 'àáâãäåèéêëìíîïòóôõöùúûüñçý';
const String _plain = 'aaaaaaeeeeiiiiooooouuuuncy';

/// Orders names for people: ignores case and accents first, then puts lower
/// case before upper case, close to `localeCompare`.
int compareNames(String a, String b) {
  String fold(String text) => text.toLowerCase().split('').map((c) {
        final at = _accented.indexOf(c);
        return at < 0 ? c : _plain[at];
      }).join();
  final folded = fold(a).compareTo(fold(b));
  return folded != 0 ? folded : b.compareTo(a);
}

/// `toISOString()`: UTC with exactly three decimals and a `Z`.
String isoMillis(DateTime value) {
  final utc = value.toUtc();
  final millis = utc.millisecond.toString().padLeft(3, '0');
  return '${utc.year.toString().padLeft(4, '0')}-${pad2(utc.month)}-${pad2(utc.day)}'
      'T${pad2(utc.hour)}:${pad2(utc.minute)}:${pad2(utc.second)}.${millis}Z';
}

/// Typed reads from a [Json] row.
extension JsonRead on Json {
  /// Text, or an empty string when the key is missing or null.
  String text(String key) => this[key]?.toString() ?? '';

  String? textOrNull(String key) => this[key]?.toString();

  /// Text that is present and not empty, else null (JavaScript truthiness).
  String? filled(String key) {
    final value = this[key]?.toString();
    return value == null || value.isEmpty ? null : value;
  }

  num? numOrNull(String key) {
    final value = this[key];
    return value is num ? value : null;
  }

  /// Whole number; decimals are truncated and a missing value is 0.
  int whole(String key) => numOrNull(key)?.toInt() ?? 0;

  bool flag(String key) => this[key] == true;

  List<Json> rows(String key) {
    final value = this[key];
    return value is List ? jsonRows(value) : const <Json>[];
  }

  List<String> texts(String key) {
    final value = this[key];
    return value is List
        ? <String>[for (final item in value) '$item']
        : const <String>[];
  }
}

/// The JSON objects inside [value]; anything else in the list is skipped.
List<Json> jsonRows(Object? value) => <Json>[
      if (value is Iterable)
        for (final item in value)
          if (item is Map) item.cast<String, Object?>(),
    ];
