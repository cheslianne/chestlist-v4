import 'package:shelf/shelf.dart';

/// The cookie's value, or an empty string when it was not sent.
String readCookie(Request request, String name) {
  for (final part in (request.headers['cookie'] ?? '').split(';')) {
    final at = part.indexOf('=');
    if (at > 0 && part.substring(0, at).trim() == name) {
      return part.substring(at + 1).trim();
    }
  }
  return '';
}

/// A cookie no script can read. Browsers send it with requests from this site
/// and with links that lead here. [life] of zero removes it.
String privateCookie(
  String name,
  String value, {
  required Duration life,
  required bool secure,
}) =>
    '$name=$value; Max-Age=${life.inSeconds}; Path=/; HttpOnly; '
    '${secure ? 'Secure; ' : ''}SameSite=Lax';
