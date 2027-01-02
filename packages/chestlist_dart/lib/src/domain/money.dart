library;

import 'js_compat.dart';

/// Integer centavo money math and PHP formatting (R-1 to R-5, R-36).

const int _maxSafeInteger = 9007199254740991;

/// Reads typed pesos (`"₱1,234.50"`, `1234.5`) into centavos. Invalid text is 0.
int parsePesoToCentavos(Object input) {
  if (input is num) return input.isFinite ? jsRound(input * 100) : 0;
  final cleaned = input.toString().replaceAll(RegExp(r'[₱,\s]'), '').trim();
  if (!RegExp(r'^-?\d+(\.\d+)?$').hasMatch(cleaned)) return 0;
  final negative = cleaned.startsWith('-');
  final parts = (negative ? cleaned.substring(1) : cleaned).split('.');
  final fraction = '${parts.length > 1 ? parts[1] : ''}00'.substring(0, 2);
  final whole = int.tryParse(parts[0]);
  if (whole == null || whole > _maxSafeInteger ~/ 100) return 0;
  final centavos = whole * 100 + int.parse(fraction);
  if (centavos > _maxSafeInteger) return 0;
  return negative ? -centavos : centavos;
}

int sumCentavos(Iterable<int> values) =>
    values.fold(0, (total, value) => total + value);

/// `₱1,234.50`; decimals appear only when needed unless [showDecimals] is set.
String formatPHP(int centavos, {bool? showDecimals, bool discrete = false}) {
  if (discrete) return '₱••••';
  final absolute = centavos.abs();
  final pesos = groupThousands(absolute ~/ 100);
  final rest = absolute % 100;
  final suffix = (showDecimals ?? rest != 0) ? '.${pad2(rest)}' : '';
  return '${centavos < 0 ? '-' : ''}₱$pesos$suffix';
}

/// Balance after applying ledger [entries] (`direction`, `amountCentavos`).
int computeBalanceFromLedger(
    int openingBalanceCentavos, Iterable<Json> entries) {
  var balance = openingBalanceCentavos;
  for (final entry in entries) {
    final amount = entry.whole('amountCentavos');
    final safe = amount < 0 ? 0 : amount;
    balance += entry['direction'] == 'inflow' ? safe : -safe;
  }
  return balance;
}

/// Hides every peso amount inside a sentence, for Discrete Mode.
String maskPesos(String text) =>
    text.replaceAll(RegExp(r'₱\s?\d[\d,]*(\.\d+)?'), '₱••••');
