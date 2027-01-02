library;

import 'dates.dart';
import 'js_compat.dart';

/// Cravings against actual buys (ADR-031, ADR-042).
///
/// The `cravings.price` column holds pesos, so prices are turned into centavos
/// before any sum and back to pesos only in the result.

const String cravingsSubcategoryId = '00000000-0000-4000-8000-000000010107';
const int cravingMatchDays = 14;

int _priceCentavos(Json craving) =>
    jsRound((craving.numOrNull('price') ?? 0) * 100);

num _pesos(int centavos) =>
    centavos % 100 == 0 ? centavos ~/ 100 : centavos / 100;

Json computeCravingTotals(Iterable<Json> cravings, int year) {
  final inYear =
      cravings.where((c) => c.text('wantedOn').startsWith('$year-')).toList();
  List<Json> having(String status) =>
      inYear.where((c) => c['status'] == status).toList();
  num total(List<Json> list) =>
      _pesos(list.fold(0, (sum, c) => sum + _priceCentavos(c)));
  final bought = having('bought');
  final resisted = having('resisted');
  return <String, Object?>{
    'year': year,
    'boughtCount': bought.length,
    'boughtTotal': total(bought),
    'resistedCount': resisted.length,
    'resistedTotal': total(resisted),
    'waitingCount': having('waiting').length,
  };
}

bool isCravingExpense({String? subcategoryId, String? subcategoryLabel}) =>
    subcategoryId == cravingsSubcategoryId ||
    (subcategoryLabel ?? '').trim().toLowerCase() == 'cravings';

/// Year totals that count both cravings and Food › Cravings expenses. A craving
/// marked bought and an expense with the same name and amount within 14 days
/// are one purchase.
Json combineCravingsWithExpenses(
  Iterable<Json> cravings,
  Iterable<Json> expenses,
  int year,
) {
  String key(String title) => collapseSpaces(title).toLowerCase();
  final base = computeCravingTotals(cravings, year);
  final yearExpenses = stableSorted(
    expenses.where((e) => e.text('date').startsWith('$year-')),
    (a, b) => b.text('date').compareTo(a.text('date')),
  );
  final matched = <String>{};
  for (final craving in cravings) {
    if (craving['status'] != 'bought' ||
        !craving.text('wantedOn').startsWith('$year-')) {
      continue;
    }
    final when = craving.textOrNull('decidedOn') ?? craving.text('wantedOn');
    for (final expense in yearExpenses) {
      if (!matched.contains(expense.text('id')) &&
          key(expense.text('title')) == key(craving.text('item')) &&
          expense.whole('amountCentavos') == _priceCentavos(craving) &&
          diffCalendarDays(expense.text('date'), when).abs() <=
              cravingMatchDays) {
        matched.add(expense.text('id'));
        break;
      }
    }
  }
  final expenseOnly =
      yearExpenses.where((e) => !matched.contains(e.text('id'))).toList();
  final boughtCentavos = jsRound((base.numOrNull('boughtTotal') ?? 0) * 100) +
      expenseOnly.fold<int>(0, (sum, e) => sum + e.whole('amountCentavos'));
  return <String, Object?>{
    'totals': <String, Object?>{
      ...base,
      'boughtCount': base.whole('boughtCount') + expenseOnly.length,
      'boughtTotal': _pesos(boughtCentavos),
    },
    'expenseOnly': expenseOnly,
  };
}

int daysWaiting(String wantedOn, String today) {
  final days = diffCalendarDays(wantedOn, today);
  return days < 0 ? 0 : days;
}
