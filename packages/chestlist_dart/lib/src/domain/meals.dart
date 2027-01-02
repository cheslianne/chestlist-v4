library;

import 'dates.dart';
import 'js_compat.dart';

/// Meals week (ADR-063) and reusing meals (ADR-089).

const Map<String, String> mealSlotLabel = <String, String>{
  'breakfast': 'Breakfast',
  'lunch': 'Lunch',
  'merienda': 'Merienda',
  'dinner': 'Dinner',
  'midnight_snack': 'Midnight snack',
};
final List<String> mealSlots = mealSlotLabel.keys.toList(growable: false);

/// The meal slot an expense belongs to, from its subcategory name.
String? mealSlotFromExpense(Json expense) {
  final key = expense
      .text('subcategoryLabel')
      .trim()
      .toLowerCase()
      .replaceAll(RegExp(r'[\s-]+'), '_');
  return mealSlotLabel.containsKey(key) ? key : null;
}

/// 7 days of 5 slots, with what was planned and what was logged as eaten.
List<List<Json>> buildMealWeek(
  String weekStart,
  Iterable<Json> planned,
  Iterable<Json> expenses,
) =>
    <List<Json>>[
      for (var day = 0; day < 7; day++)
        _mealDay(addCalendarDays(weekStart, day), planned, expenses),
    ];

List<Json> _mealDay(
        String date, Iterable<Json> planned, Iterable<Json> expenses) =>
    <Json>[
      for (final slot in mealSlots)
        <String, Object?>{
          'date': date,
          'slot': slot,
          'planned': planned
              .where((m) => m['date'] == date && m['slot'] == slot)
              .firstOrNull,
          'eaten': <Json>[
            for (final expense in stableSorted(
              expenses.where(
                  (e) => e['date'] == date && mealSlotFromExpense(e) == slot),
              (a, b) => (b.numOrNull('createdAt') ?? 0)
                  .compareTo(a.numOrNull('createdAt') ?? 0),
            ))
              <String, Object?>{
                'title': expense['title'],
                'amountCentavos': expense['amountCentavos'],
              },
          ],
        },
    ];

int mealWeekSpent(List<List<Json>> week) => week
    .expand((day) => day)
    .expand((cell) => cell.rows('eaten'))
    .fold(0, (sum, meal) => sum + meal.whole('amountCentavos'));

/// Last week's meals on the same weekday of this week. Only empty boxes from
/// [today] on are filled.
List<Json> mealsToCopy(
  List<List<Json>> lastWeek,
  List<List<Json>> thisWeek,
  String today,
) {
  final copies = <Json>[];
  for (final (dayIndex, day) in thisWeek.indexed) {
    for (final (slotIndex, cell) in day.indexed) {
      if (dayIndex >= lastWeek.length ||
          slotIndex >= lastWeek[dayIndex].length) {
        continue;
      }
      final from = lastWeek[dayIndex][slotIndex];
      final planned = from['planned'];
      final source = planned is Map
          ? planned['title']
          : from.rows('eaten').firstOrNull?['title'];
      final title = takeChars('${source ?? ''}'.trim(), 80);
      if (title.isEmpty ||
          cell.text('date').compareTo(today) < 0 ||
          cell['planned'] != null ||
          cell.rows('eaten').isNotEmpty) {
        continue;
      }
      copies.add(<String, Object?>{
        'date': cell['date'],
        'slot': cell['slot'],
        'title': title,
      });
    }
  }
  return copies;
}

/// What she eats most often for [slot]. Ties go to the newest.
List<String> usualMeals(String slot, Iterable<Json> expenses, {int limit = 6}) {
  final meals = <String, ({String title, int count, String last})>{};
  for (final expense in expenses) {
    final title = takeChars(expense.text('title').trim(), 80);
    if (title.isEmpty || mealSlotFromExpense(expense) != slot) continue;
    final date = expense.text('date');
    final seen = meals[title.toLowerCase()];
    final newer = seen == null || date.compareTo(seen.last) > 0;
    meals[title.toLowerCase()] = (
      title: newer ? title : seen.title,
      count: (seen?.count ?? 0) + 1,
      last: newer ? date : seen.last,
    );
  }
  return stableSorted(meals.values, (a, b) {
    final byCount = b.count.compareTo(a.count);
    return byCount != 0 ? byCount : b.last.compareTo(a.last);
  }).take(limit).map((m) => m.title).toList();
}
