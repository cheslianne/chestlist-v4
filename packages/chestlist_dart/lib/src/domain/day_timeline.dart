library;

import 'dart:math' as math;

import 'js_compat.dart';

/// Overview day timeline (ADR-050) and time grid lanes (ADR-055).

const int minBreakMinutes = 30;

/// "15 min", "1 hour", "1 hr 30 min".
String formatDurationShort(num minutes) {
  final safe = math.max(0, jsRound(minutes));
  if (safe < 60) return '$safe min';
  final hours = safe ~/ 60;
  final rest = safe % 60;
  if (rest == 0) return hours == 1 ? '1 hour' : '$hours hours';
  return '$hours hr $rest min';
}

String breakLabel(num minutes) => 'A ${formatDurationShort(minutes)} break.';

bool _hasLength(Json item) =>
    item.whole('endMinute') > item.whole('startMinute');

/// Blocks in order with their state against [nowMinute], and free gaps of at
/// least [minBreakMinutes]. [nowMinute] is null when the day is not today.
List<Json> buildDayTimeline(
  Iterable<Json> blocks,
  int? nowMinute, {
  bool dayIsPast = false,
}) {
  final sorted = stableSorted(blocks.where(_hasLength), (a, b) {
    final start = a.whole('startMinute') - b.whole('startMinute');
    return start != 0 ? start : a.whole('endMinute') - b.whole('endMinute');
  });
  final rows = <Json>[];
  var nextAssigned = false;
  int? coveredUntil;
  for (final block in sorted) {
    final start = block.whole('startMinute');
    final end = block.whole('endMinute');
    if (coveredUntil != null && start - coveredUntil >= minBreakMinutes) {
      rows.add(<String, Object?>{
        'kind': 'gap',
        'startMinute': coveredUntil,
        'endMinute': start,
        'minutes': start - coveredUntil,
        'isNow':
            nowMinute != null && nowMinute >= coveredUntil && nowMinute < start,
      });
    }
    coveredUntil = math.max(coveredUntil ?? 0, end);

    final String state;
    if (nowMinute == null) {
      state = dayIsPast ? 'past' : 'later';
    } else if (nowMinute >= end) {
      state = 'past';
    } else if (nowMinute >= start) {
      state = 'now';
    } else {
      state = nextAssigned ? 'later' : 'next';
      nextAssigned = true;
    }
    rows.add(<String, Object?>{
      'kind': 'block',
      'block': block,
      'durationMinutes': end - start,
      'state': state,
      'progress': switch (state) {
        'past' => 1,
        'now' => (nowMinute! - start) / (end - start),
        _ => 0,
      },
      'minutesLeft': state == 'now' ? end - nowMinute! : null,
    });
  }
  return rows;
}

/// Puts each item in the first free lane; items that overlap share a group.
List<Json> layoutTimeGrid(Iterable<Json> items) {
  final sorted = stableSorted(items.where(_hasLength), (a, b) {
    final start = a.whole('startMinute') - b.whole('startMinute');
    return start != 0 ? start : b.whole('endMinute') - a.whole('endMinute');
  });
  final placements = <Json>[];
  var group = <(Object?, int)>[];
  var laneEnds = <int>[];
  var groupEnd = -1;
  void flush() {
    for (final (id, lane) in group) {
      placements.add(<String, Object?>{
        'id': id,
        'lane': lane,
        'lanes': math.max(1, laneEnds.length),
      });
    }
    group = <(Object?, int)>[];
    laneEnds = <int>[];
  }

  for (final item in sorted) {
    final start = item.whole('startMinute');
    final end = item.whole('endMinute');
    if (start >= groupEnd && group.isNotEmpty) flush();
    var lane = laneEnds.indexWhere((laneEnd) => laneEnd <= start);
    if (lane == -1) {
      lane = laneEnds.length;
      laneEnds.add(end);
    } else {
      laneEnds[lane] = end;
    }
    group.add((item['id'], lane));
    groupEnd = math.max(groupEnd, end);
  }
  flush();
  return placements;
}

/// Hours to show: every item, and at least 7 AM to 9 PM.
({int startHour, int endHour}) gridHourRange(Iterable<Json> items) {
  var start = 7;
  var end = 21;
  for (final item in items) {
    start = math.min(start, item.whole('startMinute') ~/ 60);
    end = math.max(end, (item.whole('endMinute') / 60).ceil());
  }
  return (startHour: math.max(0, start), endHour: math.min(24, end));
}
