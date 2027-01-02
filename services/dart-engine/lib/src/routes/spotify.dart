import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:crypto/crypto.dart';
import 'package:shelf/shelf.dart';

import '../config.dart';
import '../http/api.dart';
import '../http/cookies.dart';
import '../http/json.dart';
import '../middleware/internal_auth.dart';
import '../security/crypto.dart';

const String _cookie = 'chestlist_spotify_auth';
const Duration _signInLife = Duration(minutes: 10);
const Duration _resultLife = Duration(minutes: 5);
const int _mostWaiting = 50;

const String _scopes = 'streaming user-read-email user-read-private '
    'user-read-playback-state user-modify-playback-state '
    // Only read to suggest songs.
    'user-top-read user-read-recently-played';

final RegExp _clientId = RegExp(r'^[a-zA-Z0-9]{16,64}$');
final RegExp _handoffId = RegExp(r'^[a-zA-Z0-9_-]{12,64}$');

typedef _SignIn = ({
  String verifier,
  String clientId,
  String redirectUri,
  String returnOrigin,
  String handoffId,
  String browserKey,
  DateTime until,
});

/// [browserKey] is null only in local development, where the popup
/// (127.0.0.1) and the app (localhost) do not share cookies.
typedef _Result = ({
  Json? session,
  String? error,
  String? browserKey,
  DateTime until,
});

/// Connects Spotify with PKCE in a popup (ADR-067). The tokens reach the app
/// through the popup's message and, when the browser cuts that, through one
/// read of `/api/spotify/result`. Only the browser that started may finish or
/// collect. Nothing is stored beyond memory, and no token is logged.
class SpotifyBridge {
  SpotifyBridge(this._services);

  final Services _services;
  final Map<String, _SignIn> _waiting = <String, _SignIn>{};
  final Map<String, _Result> _results = <String, _Result>{};

  ServerConfig get _config => _services.config;

  /// Null when the request is not for the bridge.
  Future<Response?> call(Request request) async {
    if (request.method != 'GET') return null;
    final path = request.url.path;
    if (!path.startsWith('api/spotify/') && path != 'spotify-callback') {
      return null;
    }
    _forgetOld();
    return switch (path) {
      'api/spotify/start' => _start(request),
      'api/spotify/result' => _collect(request),
      'api/spotify/callback' || 'spotify-callback' => await _finish(request),
      _ => null,
    };
  }

  void _forgetOld() {
    final now = _services.now();
    _waiting.removeWhere((_, signIn) => !signIn.until.isAfter(now));
    _results.removeWhere((_, result) => !result.until.isAfter(now));
    while (_waiting.length > _mostWaiting) {
      _waiting.remove(_waiting.keys.first);
    }
    while (_results.length > _mostWaiting) {
      _results.remove(_results.keys.first);
    }
  }

  bool _isSameBrowser(Request request, String browserKey) =>
      constantTimeEquals(readCookie(request, _cookie), browserKey);

  // Start --------------------------------------------------------------------------

  Response _start(Request request) {
    final query = request.url.queryParameters;
    final clientId = query['clientId']?.trim() ?? '';
    final client = clientId.isEmpty ? _config.spotifyClientId : clientId;
    if (!_clientId.hasMatch(client)) {
      return const PlainError(
              400, 'bad_request', 'A valid Spotify Client ID is required.')
          .toResponse();
    }
    final asked = query['returnOrigin']?.trim() ?? '';
    final origin = _originOf(asked.isEmpty ? _config.appUrl : asked);
    if (origin == null || !_mayReturnTo(origin)) {
      return const PlainError(
              400, 'bad_request', 'Return origin is not allowed.')
          .toResponse();
    }

    final handoffId = query['handoffId'] ?? '';
    final state = base64UrlBare(randomBytes(18));
    final signIn = (
      verifier: base64UrlBare(randomBytes(48)),
      clientId: client,
      redirectUri: '${_loopback(origin).origin}/spotify-callback',
      returnOrigin: origin.origin,
      handoffId: _handoffId.hasMatch(handoffId)
          ? handoffId
          : base64UrlBare(randomBytes(18)),
      browserKey: base64UrlBare(randomBytes(24)),
      until: _services.now().add(_signInLife),
    );
    _waiting[state] = signIn;
    return Response.found(
      Uri.https('accounts.spotify.com', '/authorize', <String, String>{
        'response_type': 'code',
        'client_id': client,
        'scope': _scopes,
        'redirect_uri': signIn.redirectUri,
        'state': state,
        'code_challenge_method': 'S256',
        'code_challenge':
            base64UrlBare(sha256.convert(ascii.encode(signIn.verifier)).bytes),
      }),
      headers: <String, String>{
        'cache-control': 'no-store',
        'set-cookie': privateCookie(_cookie, signIn.browserKey,
            life: _signInLife, secure: _config.isProd),
      },
    );
  }

  static Uri? _originOf(String text) {
    final uri = Uri.tryParse(text);
    return uri != null &&
            (uri.isScheme('http') || uri.isScheme('https')) &&
            uri.host.isNotEmpty
        ? uri
        : null;
  }

  bool _mayReturnTo(Uri to) =>
      (!_config.isProd &&
          const <String>{'localhost', '127.0.0.1'}.contains(to.host)) ||
      <String>[_config.appUrl, ..._config.allowedOrigins]
          .any((allowed) => _originOf(allowed)?.origin == to.origin);

  /// Spotify refuses `localhost`, so local development uses 127.0.0.1.
  static Uri _loopback(Uri origin) =>
      origin.host == 'localhost' ? origin.replace(host: '127.0.0.1') : origin;

  // Result -------------------------------------------------------------------------

  Response _collect(Request request) {
    final id = request.url.queryParameters['handoffId']?.trim() ?? '';
    final result = _results[id];
    final key = result?.browserKey;
    // Knowing the id is not enough: someone else could have put it in a link.
    if (result == null || (key != null && !_isSameBrowser(request, key))) {
      return jsonResponse(const <String, Object?>{'ready': false});
    }
    _results.remove(id);
    return jsonResponse(<String, Object?>{
      'ready': true,
      'ok': result.error == null,
      'session': result.session,
      'error': result.error,
    });
  }

  // Callback -----------------------------------------------------------------------

  /// Null when this server or this browser did not start the sign-in, so the
  /// web app can handle the address itself.
  Future<Response?> _finish(Request request) async {
    final query = request.url.queryParameters;
    final state = query['state'] ?? '';
    final signIn = _waiting[state];
    if (signIn == null || !_isSameBrowser(request, signIn.browserKey)) {
      return null;
    }
    _waiting.remove(state);

    final refused = query['error'] ?? '';
    final code = query['code'] ?? '';
    if (refused.isNotEmpty) {
      return _show(
        signIn,
        title: 'Spotify not connected',
        error: refused == 'access_denied'
            ? 'Spotify sign-in was cancelled.'
            : 'Spotify returned an error: $refused',
      );
    }
    if (code.isEmpty) {
      return _show(
        signIn,
        title: 'Missing authorization code',
        message:
            'Spotify did not return an authorization code. Please try again.',
        error: 'Missing authorization code from Spotify.',
      );
    }
    try {
      return await _exchange(signIn, code);
    } on Exception {
      return _show(
        signIn,
        title: 'Connection error',
        error: 'Network error connecting to Spotify.',
      );
    }
  }

  Future<Response> _exchange(_SignIn signIn, String code) async {
    final response = await _services.client.post(
      Uri.https('accounts.spotify.com', '/api/token'),
      body: <String, String>{
        'grant_type': 'authorization_code',
        'code': code,
        'redirect_uri': signIn.redirectUri,
        'client_id': signIn.clientId,
        'code_verifier': signIn.verifier,
      },
    ).timeout(const Duration(seconds: 8));
    final answer = _object(response.bodyBytes);
    final accessToken = answer.filled('access_token');
    if (response.statusCode != 200 || accessToken == null) {
      return _show(
        signIn,
        title: 'Could not finish Spotify login',
        error: answer.filled('error_description') ??
            answer.filled('error') ??
            'Spotify rejected token exchange (${response.statusCode}). Make sure Redirect URI is set to ${signIn.redirectUri}.',
      );
    }

    final me = await _profile(accessToken);
    final name = me.filled('display_name') ?? 'Spotify Member';
    final product = me['product'];
    final isPremium = product is! String || product.toLowerCase() == 'premium';
    final life = jsNumber(answer['expires_in']);
    final seconds = life.isNaN || life == 0
        ? 3600
        : life < 300
            ? 300
            : life;
    return _show(
      signIn,
      title: 'Spotify Premium Connected!',
      message: isPremium
          ? "Signed in as $name. You can close this window if it doesn't close automatically."
          : 'Signed in as $name. Note: full-song streaming needs Spotify Premium.',
      session: <String, Object?>{
        'accessToken': accessToken,
        'refreshToken': answer['refresh_token'],
        'expiresAt': _services.now().millisecondsSinceEpoch + seconds * 1000,
        'clientId': signIn.clientId,
        'displayName': name,
        'isPremium': isPremium,
      },
    );
  }

  /// Empty when Spotify does not say; the sign-in still counts.
  Future<Json> _profile(String accessToken) async {
    try {
      final response = await _services.client.get(
        Uri.https('api.spotify.com', '/v1/me'),
        headers: <String, String>{'authorization': 'Bearer $accessToken'},
      ).timeout(const Duration(seconds: 5));
      return response.statusCode == 200
          ? _object(response.bodyBytes)
          : const <String, Object?>{};
    } on Exception {
      return const <String, Object?>{};
    }
  }

  static Json _object(List<int> bytes) {
    try {
      final value = decodeJson(utf8.decode(bytes));
      return value is Json ? value : const <String, Object?>{};
    } on FormatException {
      return const <String, Object?>{};
    }
  }

  /// Keeps the result for the app to collect and shows it in the popup.
  Response _show(
    _SignIn signIn, {
    required String title,
    String? message,
    Json? session,
    String? error,
  }) {
    _results[signIn.handoffId] = (
      session: session,
      error: error,
      browserKey: signIn.redirectUri.startsWith('${signIn.returnOrigin}/')
          ? signIn.browserKey
          : null,
      until: _services.now().add(_resultLife),
    );
    // Never why: the reason can hold text from the address.
    stdout.writeln(
      '[Chestlist][Spotify] ${error == null ? 'connected' : 'not connected'}',
    );
    final nonce = base64.encode(randomBytes(16));
    return Response.ok(
      _page(
        nonce: nonce,
        title: title,
        message: message ?? error ?? '',
        returnOrigin: signIn.returnOrigin,
        payload: <String, Object?>{
          'type': 'CHESTLIST_SPOTIFY_AUTH_RESULT',
          'ok': error == null,
          'session': session,
          'error': error,
        },
      ),
      headers: <String, String>{
        'content-type': 'text/html; charset=UTF-8',
        'cache-control': 'no-store',
        'cross-origin-opener-policy': 'unsafe-none',
        'content-security-policy':
            "default-src 'self'; script-src 'nonce-$nonce'; style-src 'unsafe-inline'",
      },
    );
  }
}

/// JSON that cannot close the script it sits in.
String _inScript(Object? value) => encodeJson(value)
    .replaceAll('<', r'\u003c')
    .replaceAll('>', r'\u003e')
    .replaceAll('&', r'\u0026')
    .replaceAll('\u2028', r'\u2028')
    .replaceAll('\u2029', r'\u2029');

String _page({
  required String nonce,
  required String title,
  required String message,
  required String returnOrigin,
  required Json payload,
}) {
  const escape = HtmlEscape(
    HtmlEscapeMode(escapeLtGt: true, escapeQuot: true, escapeApos: true),
  );
  return '''
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Chestlist · Spotify</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
      font-family: system-ui, -apple-system, sans-serif; background:#F5EFEA; color:#3E332C; padding:24px; }
    .card { max-width:360px; width:100%; background:#FFFDFB; border:1px solid #E3D6CC;
      border-radius:20px; padding:24px; text-align:center; box-shadow:0 12px 30px rgba(62,51,44,0.08); }
    h1 { font-size:18px; margin:0 0 8px; }
    p { font-size:13px; color:#746458; line-height:1.5; margin:0 0 16px; }
    button { background:#A54E35; color:#fff; border:none; border-radius:999px; padding:10px 20px;
      font-weight:700; font-size:13px; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escape.convert(title)}</h1>
    <p>${escape.convert(message)}</p>
    <button type="button" id="close-btn">Close window</button>
  </div>
  <script nonce="$nonce">
    (function () {
      var payload = ${_inScript(payload)};
      var targetOrigin = ${_inScript(returnOrigin)};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, targetOrigin);
        }
      } catch (e) {}
      if (payload.ok) {
        setTimeout(function () {
          try { window.close(); } catch (e) {}
        }, 250);
      }
      var btn = document.getElementById('close-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          try { window.close(); } catch (e) {}
          setTimeout(function () {
            if (!window.closed) {
              window.location.replace(targetOrigin + '/');
            }
          }, 150);
        });
      }
    })();
  </script>
</body>
</html>''';
}
