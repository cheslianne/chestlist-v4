library;

/// Characters no site name may hold.
final RegExp _notAHost = RegExp(r'[\s<>^|%\\]');

/// [raw] as a tidy `https://` address, or null when it is anything else, so a
/// saved link can never run code.
String? normalizeHttpsUrl(String raw, {bool allowLogin = true}) {
  try {
    final url = Uri.parse(raw.trim());
    if (url.scheme != 'https' ||
        url.host.isEmpty ||
        _notAHost.hasMatch(Uri.decodeComponent(url.host)) ||
        (!allowLogin && url.userInfo.isNotEmpty)) {
      return null;
    }
    return (url.path.isEmpty ? url.replace(path: '/') : url).toString();
  } on Object {
    // Broken addresses and broken percent codes.
    return null;
  }
}
