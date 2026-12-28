import 'dart:convert';
import 'package:http/http.dart' as http;

/// Batched parallel Google Calendar API reader (ADR-029 & ARCHITECTURE.md Flow E):
/// reads up to 25 selected calendars in batches of 6 concurrently, primary first,
/// deduplicates across calendars, and isolates single-calendar failures.
class CalendarSyncService {
  CalendarSyncService({required http.Client client}) : _client = client;

  final http.Client _client;

  Future<Map<String, Object?>> fetchSelectedCalendars({
    required String accessToken,
    required String timeMinIso,
    required String timeMaxIso,
    int maxCalendars = 25,
    int batchSize = 6,
  }) async {
    final headers = <String, String>{
      'authorization': 'Bearer $accessToken',
      'accept': 'application/json',
    };

    final listRes = await _client
        .get(
          Uri.https('www.googleapis.com', '/calendar/v3/users/me/calendarList'),
          headers: headers,
        )
        .timeout(const Duration(seconds: 8));

    if (listRes.statusCode == 401) {
      throw StateError('GOOGLE_CALENDAR_UNAUTHORIZED');
    }
    if (listRes.statusCode != 200) {
      throw StateError('GOOGLE_CALENDAR_LIST_ERROR');
    }

    final listJson = jsonDecode(listRes.body) as Map<String, dynamic>;
    final rawCalendars =
        ((listJson['items'] as List<dynamic>?) ?? const <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .where((c) => (c['selected'] as bool?) ?? false)
            .toList();

    // Sort primary calendar first (ADR-029)
    rawCalendars.sort((a, b) {
      final aPrimary = (a['primary'] as bool?) == true ? 0 : 1;
      final bPrimary = (b['primary'] as bool?) == true ? 0 : 1;
      return aPrimary.compareTo(bPrimary);
    });

    final selected = rawCalendars.take(maxCalendars).toList();
    final calendarsMeta = selected
        .map((c) => <String, Object?>{
              'id': c['id'],
              'name': (c['summaryOverride'] ?? c['summary'] ?? 'Calendar').toString(),
              'color': c['backgroundColor'],
              'primary': (c['primary'] as bool?) ?? false,
            })
        .toList();

    final seenEventKeys = <String>{};
    final allEvents = <Map<String, Object?>>[];
    var failedCalendarCount = 0;

    for (var i = 0; i < selected.length; i += batchSize) {
      final batch = selected.sublist(
        i,
        i + batchSize > selected.length ? selected.length : i + batchSize,
      );

      final batchResults = await Future.wait<List<Map<String, Object?>>?>(
        batch.map((cal) async {
          try {
            return await _fetchCalendarEvents(
              calendar: cal,
              headers: headers,
              timeMinIso: timeMinIso,
              timeMaxIso: timeMaxIso,
            );
          } catch (_) {
            failedCalendarCount++;
            return null;
          }
        }),
      );

      for (final events in batchResults) {
        if (events == null) continue;
        for (final ev in events) {
          final dedupeKey = '${ev['title']}::${ev['start']}::${ev['end']}';
          if (seenEventKeys.add(dedupeKey)) {
            allEvents.add(ev);
          }
        }
      }
    }

    return <String, Object?>{
      'calendars': calendarsMeta,
      'events': allEvents,
      'eventCount': allEvents.length,
      'failedCalendarCount': failedCalendarCount,
    };
  }

  Future<List<Map<String, Object?>>> _fetchCalendarEvents({
    required Map<String, dynamic> calendar,
    required Map<String, String> headers,
    required String timeMinIso,
    required String timeMaxIso,
  }) async {
    final calId = calendar['id'] as String;
    final calName =
        (calendar['summaryOverride'] ?? calendar['summary'] ?? 'Calendar')
            .toString();
    final calColor = calendar['backgroundColor'] as String?;

    final uri = Uri.https(
      'www.googleapis.com',
      '/calendar/v3/calendars/${Uri.encodeComponent(calId)}/events',
      <String, String>{
        'singleEvents': 'true',
        'orderBy': 'startTime',
        'timeMin': timeMinIso,
        'timeMax': timeMaxIso,
        'maxResults': '250',
      },
    );

    final res = await _client.get(uri, headers: headers).timeout(
          const Duration(seconds: 8),
        );
    if (res.statusCode != 200) {
      throw StateError('Calendar fetch failed (${res.statusCode})');
    }

    final decoded = jsonDecode(res.body) as Map<String, dynamic>;
    final items = (decoded['items'] as List<dynamic>?) ?? const <dynamic>[];
    final events = <Map<String, Object?>>[];

    for (final raw in items) {
      if (raw is! Map<String, dynamic>) continue;
      if (raw['status'] == 'cancelled') continue;
      final startObj = raw['start'] as Map<String, dynamic>?;
      final endObj = raw['end'] as Map<String, dynamic>?;
      final start = (startObj?['dateTime'] ?? startObj?['date']) as String?;
      final end = (endObj?['dateTime'] ?? endObj?['date']) as String?;
      if (start == null) continue;

      final eventType = (raw['eventType'] as String?) ?? 'default';
      events.add(<String, Object?>{
        'id': raw['id'],
        'title': ((raw['summary'] as String?) ?? 'Untitled event').trim(),
        'start': start,
        'end': end ?? start,
        'allDay': startObj?['date'] != null,
        'calendarName': calName,
        'color': calColor,
        'kind': eventType == 'birthday' ? 'birthday' : 'event',
      });
    }
    return events;
  }
}
