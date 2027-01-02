library;

import 'dates.dart';
import 'ics_feed.dart';
import 'js_compat.dart';

/// Google Calendar API v3 mapping for the read-only Planner link (ADR-029).

const List<String> googleCalendarScopes = <String>[
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
];
const String googleAuthorizeUrl =
    'https://accounts.google.com/o/oauth2/v2/auth';
const String googleTokenUrl = 'https://oauth2.googleapis.com/token';
const String googleCalendarApi = 'https://www.googleapis.com/calendar/v3';

String buildGoogleCalendarAuthUrl({
  required String clientId,
  required String redirectUri,
  required String state,
}) {
  final query = Uri(queryParameters: <String, String>{
    'client_id': clientId,
    'redirect_uri': redirectUri,
    'response_type': 'code',
    'scope': googleCalendarScopes.join(' '),
    // A refresh token, so syncing keeps working without asking again.
    'access_type': 'offline',
    'prompt': 'consent',
    'include_granted_scopes': 'true',
    'state': state,
  }).query;
  return '$googleAuthorizeUrl?$query';
}

List<Json> _items(Object? payload) => payload is Map && payload['items'] is List
    ? jsonRows(payload['items'])
    : const <Json>[];

/// Calendars ticked in Google Calendar, the main one first.
List<Json> pickVisibleCalendars(Object? payload) => stableSorted(<Json>[
      for (final item in _items(payload))
        if (item['id'] is String &&
            item['selected'] != false &&
            item['hidden'] != true)
          <String, Object?>{
            'id': item['id'],
            'name': takeChars(
              item.filled('summaryOverride') ??
                  item.filled('summary') ??
                  'Calendar',
              80,
            ),
            'color': item['backgroundColor'] is String
                ? item['backgroundColor']
                : null,
            'primary': item['primary'] == true,
          },
    ], (a, b) {
      if (a['primary'] != b['primary']) return a.flag('primary') ? -1 : 1;
      return compareNames(a.text('name'), b.text('name'));
    });

({int ms, bool allDay})? _parseTime(Object? raw) {
  if (raw is! Map) return null;
  final dateTime = raw['dateTime'];
  if (dateTime is String) {
    final at = DateTime.tryParse(dateTime);
    return at == null ? null : (ms: at.millisecondsSinceEpoch, allDay: false);
  }
  final date = raw['date'];
  if (date is! String || !isoDatePattern.hasMatch(date)) return null;
  return (
    ms: parseCalendarDate(date).subtract(manilaOffset).millisecondsSinceEpoch,
    allDay: true,
  );
}

/// Turns one calendar's `events.list` response into events per day.
List<Json> mapGoogleEvents(
  Json calendar,
  Object? payload, {
  required String fromDate,
  required String toDate,
}) {
  final events = <Json>[];
  for (final item in _items(payload)) {
    if (item['status'] == 'cancelled' ||
        item['eventType'] == 'workingLocation') {
      continue;
    }
    final start = _parseTime(item['start']);
    if (start == null) continue;
    final end = _parseTime(item['end']) ?? start;
    final title = item['summary'];
    final location = item['location'];
    events.addAll(splitEventIntoDays(
      key: '${calendar['id']}:${item['id'] ?? start.ms}',
      title: title is String ? title : '',
      location: location is String ? location : '',
      startMs: start.ms,
      endMs: end.ms,
      allDay: start.allDay,
      fromDate: fromDate,
      toDate: toDate,
      extra: <String, Object?>{
        'calendarName': calendar['name'],
        'color': calendar['color'],
        'kind': item['eventType'] == 'birthday' ? 'birthday' : 'event',
      },
    ));
  }
  return events;
}

/// Joins several calendars and drops an event that appears in two of them.
List<Json> mergeCalendarEvents(Iterable<List<Json>> lists) {
  final seen = <String>{};
  return stableSorted(
    lists.expand((list) => list).where((e) => seen.add(
          '${e['date']}|${e['startMinute'] ?? 'x'}|${e['allDay']}|'
          '${e.text('title').toLowerCase()}',
        )),
    compareCalendarEvents,
  );
}

List<Json> toCalendarSources(Iterable<Json> calendars) => <Json>[
      for (final calendar in calendars)
        <String, Object?>{'name': calendar['name'], 'color': calendar['color']},
    ];
