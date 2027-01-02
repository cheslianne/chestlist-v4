import 'dart:convert';
import 'dart:isolate';
import 'dart:math';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import '../data/supabase.dart';
import '../http/json.dart';
import '../security/crypto.dart';

const Duration _timeout = Duration(seconds: 12);
const int _maxCalendars = 25;
const int _maxPages = 10;
const int _maxEvents = 5000;
const int _atOnce = 6;

const String _unreachable =
    'Could not reach Google Calendar right now. Your saved events are still shown.';
const String _signedOut =
    'Google signed Chestlist out of your calendar. Connect again to keep syncing.';

const ApiError invalidCalendarLink = ApiError(
  400,
  'INVALID_URL',
  'Paste the "Secret address in iCal format" from Google Calendar settings (it starts with https://calendar.google.com/calendar/ical/).',
);
const ApiError _linkRejected = ApiError(
  400,
  'LINK_REJECTED',
  'Google no longer accepts this link. If you reset the secret address in Google Calendar, paste the new one.',
);
const ApiError _fetchFailed = ApiError(400, 'FETCH_FAILED', _unreachable);
const ApiError _tooLarge = ApiError(
  400,
  'TOO_LARGE',
  'This calendar is larger than 10 MB. Try a smaller calendar.',
);
const ApiError _notCalendar = ApiError(
  400,
  'NOT_CALENDAR',
  'That link did not return a calendar. Copy the iCal address again.',
);

/// Google refused or could not be reached; [message] is for the person.
class _GoogleError implements Exception {
  const _GoogleError([this.message = _unreachable]);

  final String message;
  bool get isSignedOut => message == _signedOut;
}

final RegExp _icalPath = RegExp(
  r'^/calendar/ical/[^/]+/(private-[A-Za-z0-9]+|public)/basic\.ics$',
);

/// The link without extras, or null when it is not a Google Calendar iCal
/// address. Nothing else may be fetched, so the server cannot be pointed at
/// another host.
String? normalizeGoogleIcalUrl(String raw) {
  final url = Uri.tryParse(
    raw
        .trim()
        .replaceFirst(RegExp('^webcal://', caseSensitive: false), 'https://'),
  );
  return url != null &&
          url.scheme == 'https' &&
          url.host == 'calendar.google.com' &&
          url.userInfo.isEmpty &&
          url.port == 443 &&
          _icalPath.hasMatch(url.path)
      ? 'https://calendar.google.com${url.path}'
      : null;
}

/// A connected calendar: `provider`, `secret` (the iCal link or the refresh
/// token), `calendarName`, `calendars`, `events`, `lastSyncedAt`,
/// `lastAttemptAt` and `lastError`.
///
/// The link and the events are encrypted, and the table is the server's only,
/// so these reads use the server connection.
class GoogleCalendarService {
  GoogleCalendarService({
    required this.config,
    required this.client,
    required this.db,
    required this.now,
  });

  final ServerConfig config;
  final http.Client client;
  final Db db;
  final DateTime Function() now;

  final Map<String, Future<Json>> _syncing = <String, Future<Json>>{};

  bool get _configured => config.googleCalendarConfigured;
  String get _nowIso => isoMillis(now());
  String get _today => manilaDateOf(now());

  Json status(Json? feed) => <String, Object?>{
        'connected': feed != null,
        'calendarName': feed?['calendarName'],
        'lastSyncedAt': feed?['lastSyncedAt'],
        'lastError': feed?['lastError'],
        'eventCount': feed?.rows('events').length ?? 0,
        'method': feed == null
            ? null
            : feed['provider'] == 'google_api'
                ? 'api'
                : 'ical',
        'apiConfigured': _configured,
        'needsReconnect': feed?['lastError'] == _signedOut,
        'calendars': feed?.rows('calendars') ?? const <Json>[],
      };

  /// Older than 30 minutes.
  bool isStale(Json feed) {
    final last = DateTime.tryParse(
      feed.filled('lastAttemptAt') ?? feed.filled('lastSyncedAt') ?? '',
    );
    return last == null ||
        now().difference(last) >= const Duration(minutes: 30);
  }

  Future<Json?> load(String userId) async {
    final row =
        await db.find('calendar_feeds', <String, Object>{'user_id': userId});
    if (row == null) return null;
    final key = config.diaryEncryptionKey;
    final secret = decryptText(row.text('url_ciphertext'), key);
    final sealed = row.filled('events_ciphertext');
    // A year of events is large enough to hold up other requests.
    final saved =
        sealed == null ? null : await Isolate.run(() => _open(sealed, key));
    return <String, Object?>{
      'provider':
          row['provider'] == 'google_api' ? 'google_api' : 'google_ical',
      'secret': secret,
      'calendarName': row.filled('calendar_name'),
      // ADR-028 rows hold a list of events, ADR-029 rows hold both lists.
      'events': jsonRows(saved is Json ? saved['events'] : saved),
      'calendars': jsonRows(saved is Json ? saved['calendars'] : null),
      'lastSyncedAt': row.filled('last_synced_at'),
      'lastAttemptAt': row.filled('last_attempt_at'),
      'lastError': row.filled('last_error'),
    };
  }

  Future<Json> _save(String userId, Json feed) async {
    final key = config.diaryEncryptionKey;
    final isApi = feed['provider'] == 'google_api';
    final events = feed.rows('events');
    final text = encodeJson(
      isApi
          ? <String, Object?>{
              'events': events,
              'calendars': feed.rows('calendars')
            }
          : events,
    );
    await db.upsert(
      'calendar_feeds',
      <String, Object?>{
        'user_id': userId,
        'provider': feed['provider'],
        'url_ciphertext': encryptText(feed.text('secret'), key),
        'events_ciphertext': await Isolate.run(() => encryptText(text, key)),
        'event_count': events.length,
        'calendar_name': feed['calendarName'],
        'last_synced_at': feed['lastSyncedAt'],
        'last_attempt_at': feed['lastAttemptAt'],
        'last_error': feed['lastError'],
        'updated_at': _nowIso,
      },
      onConflict: 'user_id',
    );
    return feed;
  }

  /// Connects an iCal link after checking that it works.
  Future<Json> connectLink(String userId, String url) async {
    final parsed = await _readLink(url);
    await _forgetAccess(await _previous(userId));
    return _save(userId, <String, Object?>{
      'provider': 'google_ical',
      'secret': url,
      ...parsed,
      'lastSyncedAt': _nowIso,
      'lastAttemptAt': _nowIso,
      'lastError': null,
    });
  }

  Future<void> disconnect(String userId) async {
    final previous = await _previous(userId);
    await db.delete('calendar_feeds', <String, Object>{'user_id': userId});
    await _forgetAccess(previous);
  }

  Future<Json?> _previous(String userId) async {
    try {
      return await load(userId);
    } on Exception {
      return null;
    }
  }

  /// Tells Google to drop Chestlist's access; failing changes nothing here.
  Future<void> _forgetAccess(Json? feed) async {
    if (feed != null && feed['provider'] == 'google_api') {
      await _revoke(feed.text('secret'));
    }
  }

  Future<void> _revoke(String token) async {
    try {
      await client.post(
        Uri.parse('https://oauth2.googleapis.com/revoke'),
        body: <String, String>{'token': token},
      ).timeout(_timeout);
    } on Exception {
      // Google also lets the person remove the access themself.
    }
  }

  /// Reads the connected calendar again. Two calls for one person share the
  /// work, and a failure keeps the saved events.
  Future<Json> sync(String userId) =>
      _syncing[userId] ??= _sync(userId).whenComplete(() {
        // Returns nothing: whenComplete would wait for a returned future, and
        // this one is the sync itself.
        _syncing.remove(userId);
      });

  Future<Json> _sync(String userId) async {
    final feed = await load(userId);
    if (feed == null) return status(null);
    final isApi = feed['provider'] == 'google_api';
    if (isApi && !_configured) return status(feed);
    Json result;
    try {
      final fresh = isApi
          ? await _readApi(feed.text('secret'))
          : await _readLink(feed.text('secret'));
      result = <String, Object?>{
        ...fresh,
        'lastSyncedAt': _nowIso,
        'lastError': null
      };
    } on ApiError catch (error) {
      result = <String, Object?>{'lastError': error.message};
    } on _GoogleError catch (error) {
      result = <String, Object?>{'lastError': error.message};
    }
    return status(
      await _save(
        userId,
        <String, Object?>{...feed, ...result, 'lastAttemptAt': _nowIso},
      ),
    );
  }

  // The secret iCal link (ADR-028) ---------------------------------------------

  Future<Json> _readLink(String rawUrl) async {
    final url = normalizeGoogleIcalUrl(rawUrl);
    if (url == null) throw invalidCalendarLink;
    final String text;
    try {
      final request = http.Request('GET', Uri.parse(url))
        ..followRedirects = false
        ..headers['accept'] = 'text/calendar';
      final response = await client.send(request).timeout(_timeout);
      if (const <int>{401, 403, 404}.contains(response.statusCode)) {
        throw _linkRejected;
      }
      if (response.statusCode != 200) throw _fetchFailed;
      final bytes = <int>[];
      await for (final chunk in response.stream.timeout(_timeout)) {
        bytes.addAll(chunk);
        if (bytes.length > maxFeedBytes) throw _tooLarge;
      }
      text = utf8.decode(bytes, allowMalformed: true);
    } on ApiError {
      rethrow;
    } on Exception {
      throw _fetchFailed;
    }
    final from = addCalendarDays(_today, -60);
    final to = addCalendarDays(_today, 180);
    try {
      final parsed = await Isolate.run(
          () => parseIcsFeed(text, fromDate: from, toDate: to));
      return <String, Object?>{
        'calendarName': parsed['calendarName'],
        'events': parsed['events'],
      };
    } on FormatException {
      throw _notCalendar;
    }
  }

  // Google sign-in (ADR-029) -----------------------------------------------------

  /// Finishes Google sign-in and returns the word for the app's address:
  /// `connected`, `missing_access` or `error`.
  Future<String> finishSignIn(String userId, String code) async {
    final String refreshToken;
    try {
      final reply = await _google(
        Uri.parse(googleTokenUrl),
        form: <String, String>{
          'code': code,
          'client_id': config.googleCalendarClientId,
          'client_secret': config.googleCalendarClientSecret,
          'redirect_uri': config.googleCalendarRedirectUri,
          'grant_type': 'authorization_code',
        },
      );
      final token = reply.filled('refresh_token');
      if (token == null || reply.filled('access_token') == null) return 'error';
      refreshToken = token;
      // The boxes on Google's screen can be unticked.
      final granted = reply
          .text('scope')
          .split(' ')
          .where((scope) => scope.isNotEmpty)
          .toSet();
      if (granted.isNotEmpty && !granted.containsAll(googleCalendarScopes)) {
        await _revoke(refreshToken);
        return 'missing_access';
      }
    } on _GoogleError {
      return 'error';
    }
    try {
      final previous = await _previous(userId);
      if (previous?['secret'] != refreshToken) await _forgetAccess(previous);
      Json read;
      try {
        read = <String, Object?>{
          ...await _readApi(refreshToken),
          'lastSyncedAt': _nowIso,
          'lastError': null,
        };
      } on _GoogleError catch (error) {
        // Signed in but not read yet; the next visit tries again.
        read = <String, Object?>{
          'calendarName': null,
          'calendars': const <Json>[],
          'events': const <Json>[],
          'lastSyncedAt': null,
          'lastError': error.message,
        };
      }
      await _save(userId, <String, Object?>{
        'provider': 'google_api',
        'secret': refreshToken,
        ...read,
        'lastAttemptAt': _nowIso,
      });
      return 'connected';
    } on Exception {
      return 'error';
    }
  }

  Future<Json> _readApi(String refreshToken) async {
    final fromDate = addCalendarDays(_today, -60);
    final toDate = addCalendarDays(_today, 400);
    String midnight(String date) =>
        isoMillis(DateTime.parse('${date}T00:00:00+08:00'));

    final reply = await _google(
      Uri.parse(googleTokenUrl),
      form: <String, String>{
        'refresh_token': refreshToken,
        'client_id': config.googleCalendarClientId,
        'client_secret': config.googleCalendarClientSecret,
        'grant_type': 'refresh_token',
      },
    );
    final accessToken = reply.filled('access_token');
    if (accessToken == null) throw const _GoogleError(_signedOut);

    final calendars = pickVisibleCalendars(
      await _google(
        Uri.parse('$googleCalendarApi/users/me/calendarList?maxResults=250'),
        accessToken: accessToken,
      ),
    ).take(_maxCalendars).toList();

    Future<List<List<Json>>?> read(Json calendar) async {
      final pages = <List<Json>>[];
      var count = 0;
      String? pageToken;
      try {
        for (var page = 0; page < _maxPages; page += 1) {
          final payload = await _google(
            Uri.parse(
              '$googleCalendarApi/calendars/${Uri.encodeComponent(calendar.text('id'))}/events',
            ).replace(
              queryParameters: <String, String>{
                'timeMin': midnight(addCalendarDays(fromDate, -1)),
                'timeMax': midnight(addCalendarDays(toDate, 1)),
                'singleEvents': 'true',
                'orderBy': 'startTime',
                'maxResults': '2500',
                'fields':
                    'nextPageToken,items(id,status,summary,location,start,end,eventType)',
                if (pageToken != null) 'pageToken': pageToken,
              },
            ),
            accessToken: accessToken,
          );
          final events = mapGoogleEvents(calendar, payload,
              fromDate: fromDate, toDate: toDate);
          pages.add(events);
          count += events.length;
          pageToken = payload.filled('nextPageToken');
          if (pageToken == null || count >= _maxEvents) break;
        }
        return pages;
      } on _GoogleError catch (error) {
        if (error.isSignedOut) rethrow;
        // One broken calendar must not hide the others.
        return null;
      }
    }

    final results = <List<List<Json>>?>[];
    for (var i = 0; i < calendars.length; i += _atOnce) {
      results.addAll(
        await Future.wait(
          calendars.sublist(i, min(i + _atOnce, calendars.length)).map(read),
        ),
      );
    }
    final readable = results.whereType<List<List<Json>>>().toList();
    if (calendars.isNotEmpty && readable.isEmpty) throw const _GoogleError();

    final lists = <List<Json>>[];
    var total = 0;
    for (final pages in readable) {
      lists.addAll(pages);
      total += pages.fold<int>(0, (sum, page) => sum + page.length);
      if (total >= _maxEvents) break;
    }
    final named = calendars.where((c) => c.flag('primary')).firstOrNull ??
        calendars.firstOrNull;
    return <String, Object?>{
      'calendarName': named?['name'],
      'calendars': toCalendarSources(calendars),
      'events': mergeCalendarEvents(lists).take(_maxEvents).toList(),
    };
  }

  Future<Json> _google(
    Uri url, {
    String? accessToken,
    Map<String, String>? form,
  }) async {
    final request = http.Request(form == null ? 'GET' : 'POST', url)
      ..followRedirects = false;
    if (accessToken != null) {
      request.headers['authorization'] = 'Bearer $accessToken';
    }
    if (form != null) request.bodyFields = form;
    final http.Response response;
    try {
      response = await http.Response.fromStream(
        await client.send(request).timeout(_timeout),
      ).timeout(_timeout);
    } on Exception {
      throw const _GoogleError();
    }
    Object? body;
    try {
      body = decodeJson(utf8.decode(response.bodyBytes, allowMalformed: true));
    } on FormatException {
      // Judged by its status below.
    }
    final reply = body is Json ? body : <String, Object?>{};
    final code = response.statusCode;
    if (code == 401 || (code == 400 && reply['error'] == 'invalid_grant')) {
      throw const _GoogleError(_signedOut);
    }
    if (code == 403) {
      throw const _GoogleError(
        'Google did not allow Chestlist to read your calendar. Connect again and tick both calendar boxes.',
      );
    }
    if (code < 200 || code >= 300) throw const _GoogleError();
    return reply;
  }
}

Object? _open(String sealed, String key) {
  try {
    return decodeJson(decryptText(sealed, key));
  } on FormatException {
    return null;
  }
}
