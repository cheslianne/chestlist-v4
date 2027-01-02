import 'dart:async';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf.dart';

import '../config.dart';
import '../data/notes_store.dart';
import '../http/api.dart';
import '../http/cookies.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../middleware/rate_limit.dart';
import '../security/crypto.dart';
import '../security/pin.dart';

const String unlockCookie = 'chestlist_notes_unlock';

const Refusal _badPin =
    (code: 'INVALID_PIN', message: 'PIN must be exactly 4 digits.');

final Rule _pin = Fields(<String, Rule>{'pin': Text(pattern: diaryPin)});

final Rule _reset = Fields(<String, Rule>{
  'password': const Text(min: 1, max: 256),
  'newPin': Text(pattern: diaryPin),
});

final Rule _entry = Fields(<String, Rule>{
  'id': const Text(min: 1, max: 120).optional,
  'title': const Text(max: 180).optional,
  'date': dateText(),
  'formattedDate': const Text(max: 120).optional,
  'content': const Text(max: 40000),
  'mood': const OneOf(<String>[
    'Happy',
    'Calm',
    'Excited',
    'Grateful',
    'Inspired',
    'Tired',
    'Anxious',
    'Sad',
    'Frustrated',
    'Yearning',
  ]).orElse('Calm'),
  'moodSource':
      const OneOf(<String>['auto', 'user', 'ai', 'estimate']).orElse('auto'),
  'detectedLanguage':
      const OneOf(<String>['English', 'Tagalog', 'Taglish']).optional,
  'aiSummary': const Text(max: 240).optional,
  'aiEnergy': const OneOf(<String>['low', 'medium', 'high']).optional,
  'aiThemes': const Items(Text(max: 40), max: 5).optional,
  'analyzedHash': const Text(max: 120).optional,
  'location': const Text(max: 120).optional,
  'stickers': const Items(Anything(), max: 40).orElse(const <Object?>[]),
  'attachedSong': const Anything(),
  'createdAt': const Number(whole: true, above: 0).optional,
});

NotesStore _store(Call c) => NotesStore(c.serverDb, c.userId, c.now, c.config);

Response _withCookie(Call c, Response response, String token,
        {Duration life = diaryOpenFor}) =>
    response.change(
      headers: <String, String>{
        'set-cookie': privateCookie(unlockCookie, token,
            life: life, secure: c.config.isProd),
      },
    );

Response _forgetCookie(Call c, Response response) =>
    _withCookie(c, response, '', life: Duration.zero);

/// The Private Diary (ADR-006). Everything but the lock itself answers
/// `423 NOTES_LOCKED` until the PIN was entered, so a locked diary never looks
/// like an empty one.
void addNotesRoutes(ApiRoutes routes) {
  final services = routes.services;
  final pinLimiter = WindowLimiter(
    limit: 30,
    window: const Duration(minutes: 15),
    code: 'PIN_RATE_LIMITED',
    message: 'Too many PIN requests. Please wait before trying again.',
    trustProxy: services.config.trustProxy,
    now: services.now,
  );
  final turns = _Turns();

  routes
    ..get('/pin-status', (c) async {
      final store = _store(c);
      final token = readCookie(c.request, unlockCookie);
      final lock = await store.lock();
      final isOpen = await store.isOpen(token);
      final until = lock?.lockedUntil;
      final response = ok(<String, Object?>{
        'isConfigured': lock?.isConfigured ?? false,
        'failedAttempts': lock?.failedAttempts ?? 0,
        'lockedUntil': until != null && until.isAfter(c.now)
            ? until.millisecondsSinceEpoch
            : 0,
        'lockoutDurationLevel': lock?.lockoutLevel ?? 0,
        'isUnlocked': isOpen,
      });
      return isOpen ? _withCookie(c, response, token) : response;
    })
    ..post(
      '/pin/set',
      (c) async {
        final store = _store(c);
        final isConfigured = (await store.lock())?.isConfigured ?? false;
        if (isConfigured &&
            !await store.isOpen(readCookie(c.request, unlockCookie))) {
          throw const ApiError(
            423,
            'NOTES_LOCKED',
            'Unlock your Diary or use Forgot PIN before changing your PIN.',
          );
        }
        return _useNewPin(c, c.body.text('pin'),
            <String, Object?>{'isConfigured': true, 'isUnlocked': true});
      },
      limiter: pinLimiter,
      body: _pin,
      invalid: _badPin,
    )
    // Tries for one account wait their turn, so guesses sent all at once are
    // counted one by one and cannot get past the lockout (ADR-067).
    ..post(
      '/unlock',
      (c) => turns.take(c.userId, () => _unlock(c)),
      limiter: pinLimiter,
      body: _pin,
      invalid: _badPin,
    )
    ..post('/lock', (c) async {
      final token = readCookie(c.request, unlockCookie);
      if (token.isNotEmpty) await _store(c).close(token);
      return _forgetCookie(c, ok(const <String, Object?>{'locked': true}));
    })
    ..post(
      '/pin/reset',
      (c) async {
        if (!await _isPassword(c, c.body.text('password'))) {
          throw const ApiError(
            401,
            'INVALID_PASSWORD',
            'Account password did not match. Please try again.',
          );
        }
        // Entries are encrypted with the server's key, not with the PIN, so
        // they stay readable.
        return _useNewPin(c, c.body.text('newPin'),
            <String, Object?>{'reset': true, 'isUnlocked': true});
      },
      limiter: pinLimiter,
      body: _reset,
      invalid: (
        code: 'INVALID_RESET_REQUEST',
        message: 'Enter your account password and a new 4-digit PIN.',
      ),
    )
    ..get(
      '/entries',
      (c) => _whenOpen(
        c,
        (store) async =>
            ok(<String, Object?>{'entries': await store.entries()}),
      ),
    )
    ..post(
      '/entries',
      (c) => _whenOpen(c, (store) async {
        // Checked here, so a locked diary says it is locked first.
        final entry = _clean(c);
        return ok(<String, Object?>{
          'entry': await store.saveEntry(entry) ?? (throw _badEntry),
        });
      }),
      body: const Whole(),
    )
    ..delete(
      '/entries/<id>',
      (c) => _whenOpen(c, (store) async {
        final id = c.param('id').trim();
        if (id.isEmpty) {
          throw const ApiError(
              400, 'INVALID_ID', 'Diary entry ID is required.');
        }
        await store.deleteEntry(id);
        return ok(const <String, Object?>{'deleted': true});
      }),
    );
}

const ApiError _badEntry = ApiError(
  400,
  'INVALID_DIARY_ENTRY',
  'Please check your diary entry fields and try again.',
);

Json _clean(Call c) {
  final issues = <Issue>[];
  final sent = _entry.read(c.body['body'], const <String>[], issues);
  if (issues.isNotEmpty) throw _badEntry;
  final entry = sent! as Json;
  final words = entry.text('content').trim();
  final nowMs = c.now.millisecondsSinceEpoch;
  return <String, Object?>{
    ...entry,
    'id': entry['id'] ?? newUuid(),
    'userId': c.userId,
    'wordCount': words.isEmpty ? 0 : words.split(RegExp(r'\s+')).length,
    'createdAt': entry['createdAt'] ?? nowMs,
    'updatedAt': nowMs,
  };
}

/// Runs [action] only while this browser has the diary open.
Future<Response> _whenOpen(
  Call c,
  Future<Response> Function(NotesStore store) action,
) async {
  final token = readCookie(c.request, unlockCookie);
  if (token.isEmpty) {
    throw const ApiError(
      423,
      'NOTES_LOCKED',
      'Your Private Diary is locked. Enter your 4-digit PIN to continue.',
    );
  }
  final store = _store(c);
  final bool isOpen;
  try {
    isOpen = await store.isOpen(token);
  } catch (error) {
    logFailure(error, c.request);
    throw const ApiError(
      500,
      'INTERNAL_ERROR',
      'Something went wrong checking your Diary lock.',
    );
  }
  if (!isOpen) {
    return _forgetCookie(
      c,
      const ApiError(
        423,
        'NOTES_LOCKED',
        'Your Private Diary auto-locked after inactivity. Enter your PIN to unlock.',
      ).toResponse(),
    );
  }
  Response response;
  try {
    response = await action(store);
  } on ApiError catch (error) {
    response = error.toResponse();
  }
  // Sent again on every use, so the browser keeps the cookie as long as the
  // server keeps the diary open.
  return _withCookie(c, response, token);
}

/// Saves the PIN, closes the diary everywhere else and opens it here.
Future<Response> _useNewPin(Call c, String pin, Json answer) async {
  final store = _store(c);
  await store.savePin(await hashPin(pin));
  await store.close();
  return _withCookie(c, ok(answer), await store.open());
}

Future<Response> _unlock(Call c) async {
  // Read after waiting, not when the request came in.
  final now = c.services.now();
  final store = NotesStore(c.serverDb, c.userId, now, c.config);
  final lock = await store.lock();
  if (lock == null || !lock.isConfigured || lock.pinHash.isEmpty) {
    throw const ApiError(
        409, 'PIN_NOT_CONFIGURED', 'Set a 4-digit Diary PIN first.');
  }

  Response refused(int seconds, {int? failedAttempts}) => jsonResponse(
        <String, Object?>{
          'data': <String, Object?>{
            'success': false,
            'isLocked': seconds > 0,
            'remainingLockoutSeconds': seconds,
            if (failedAttempts != null) 'failedAttempts': failedAttempts,
          },
          'error': seconds > 0
              ? <String, Object?>{
                  'code': 'PIN_LOCKED_OUT',
                  'message':
                      'Too many failed attempts. Locked for ${seconds}s.',
                }
              : const <String, Object?>{
                  'code': 'INCORRECT_PIN',
                  'message': 'Incorrect PIN. Try again.',
                },
        },
        status: seconds > 0 ? 429 : 401,
      );

  final until = lock.lockedUntil;
  if (until != null && until.isAfter(now)) {
    return refused((until.difference(now).inMilliseconds / 1000).ceil());
  }
  if (!await isPin(c.body.text('pin'), lock.pinHash)) {
    final next = afterWrongPin(lock.failedAttempts, lock.lockoutLevel);
    await store.saveTries(
      failedAttempts: next.failedAttempts,
      lockoutLevel: next.lockoutLevel,
      lockedUntil: next.lockSeconds == 0
          ? null
          : now.add(Duration(seconds: next.lockSeconds)),
    );
    return refused(next.lockSeconds, failedAttempts: next.failedAttempts);
  }
  await store.saveTries();
  return _withCookie(
    c,
    ok(const <String, Object?>{
      'success': true,
      'isLocked': false,
      'remainingLockoutSeconds': 0,
    }),
    await store.open(),
  );
}

/// Asks Supabase Auth whether this is the account's password.
Future<bool> _isPassword(Call c, String password) async {
  final ServerConfig(:supabaseUrl, :supabaseAnonKey) = c.config;
  if (c.email.isEmpty || supabaseUrl.isEmpty || supabaseAnonKey.isEmpty) {
    return false;
  }
  final http.Response response;
  try {
    response = await c.services.client
        .post(
          Uri.parse('$supabaseUrl/auth/v1/token?grant_type=password'),
          headers: <String, String>{
            'apikey': supabaseAnonKey,
            'content-type': 'application/json',
          },
          body: encodeJson(
              <String, Object?>{'email': c.email, 'password': password}),
        )
        .timeout(const Duration(seconds: 15));
  } on Exception {
    return false;
  }
  if (response.statusCode != 200) return false;
  final answer = decodeJson(response.body);
  final user = answer is Json ? answer['user'] : null;
  // The password must belong to the person who is signed in.
  return user is Json && user['id'] == c.userId;
}

/// Runs one action at a time for each account.
class _Turns {
  final Map<String, Future<void>> _last = <String, Future<void>>{};

  Future<T> take<T>(String userId, Future<T> Function() action) async {
    final before = _last[userId];
    final done = Completer<void>();
    _last[userId] = done.future;
    try {
      if (before != null) await before;
      return await action();
    } finally {
      done.complete();
      if (_last[userId] == done.future) unawaited(_last.remove(userId));
    }
  }
}
