/// Answers kept in memory for a while, the oldest dropped first when full.
class Kept<T> {
  Kept({required this.life, this.max = 300});

  final Duration life;
  final int max;
  final Map<String, ({T value, DateTime until})> _kept =
      <String, ({T value, DateTime until})>{};

  /// Null when nothing is kept, which is different from a kept null.
  ({T value})? operator [](String key) {
    final hit = _kept[key];
    return hit != null && hit.until.isAfter(DateTime.now())
        ? (value: hit.value)
        : null;
  }

  void operator []=(String key, T value) {
    _kept.remove(key);
    if (_kept.length >= max) _kept.remove(_kept.keys.first);
    _kept[key] = (value: value, until: DateTime.now().add(life));
  }
}

/// Keeps answers and lets requests for the same thing share one call. Failures
/// are not kept, nor are answers [worthKeeping] turns down.
class Remembered<T> {
  Remembered(
    this._load, {
    required Duration life,
    int max = 300,
    bool Function(T answer)? worthKeeping,
  })  : _kept = Kept<T>(life: life, max: max),
        _worthKeeping = worthKeeping;

  final Future<T> Function(String key) _load;
  final bool Function(T answer)? _worthKeeping;
  final Kept<T> _kept;
  final Map<String, Future<T>> _running = <String, Future<T>>{};

  Future<T> call(String key) {
    final hit = _kept[key];
    return hit != null
        ? Future<T>.value(hit.value)
        : _running[key] ??= _run(key);
  }

  Future<T> _run(String key) async {
    try {
      final value = await _load(key);
      if (_worthKeeping?.call(value) ?? true) _kept[key] = value;
      return value;
    } finally {
      _running.remove(key)?.ignore();
    }
  }
}
