import 'package:chestlist_dart/chestlist_dart.dart';

import 'ai_json_service.dart';

const String _prompt =
    'Read this grocery or store receipt. Return JSON only. If it is not a receipt or no item prices can be read, set readable to false.';
const String _instruction =
    'You read Philippine store receipts for a personal budget app. List each purchased item once with the amount paid for that line in pesos (quantity already multiplied). Skip subtotal, VAT, change, cash tendered, discounts summary and loyalty lines. Use short readable item names, not codes. Also return the store name, the receipt date as YYYY-MM-DD if printed, and the grand total in pesos. Never invent items you cannot read.';
const String _keys =
    'Keys: "readable" (boolean), "store" (string or null), "date" (YYYY-MM-DD or null), "items" (array of {"name": string, "price": number}), "total" (number or null).';

const Json _schema = <String, Object?>{
  'type': 'OBJECT',
  'properties': <String, Object?>{
    'readable': <String, Object?>{'type': 'BOOLEAN'},
    'store': <String, Object?>{'type': 'STRING', 'nullable': true},
    'date': <String, Object?>{'type': 'STRING', 'nullable': true},
    'items': <String, Object?>{
      'type': 'ARRAY',
      'items': <String, Object?>{
        'type': 'OBJECT',
        'properties': <String, Object?>{
          'name': <String, Object?>{'type': 'STRING'},
          'price': <String, Object?>{'type': 'NUMBER'},
        },
        'required': <String>['name', 'price'],
      },
    },
    'total': <String, Object?>{'type': 'NUMBER', 'nullable': true},
  },
  'required': <String>['readable', 'items'],
};

/// Reads a receipt photo into items and prices (ADR-063). Nothing is logged as
/// an expense: the person checks the list first. Null when it cannot be read.
Future<Json?> readReceipt(AiJsonService ai, AiImage image) =>
    ai.readPhoto<Json>(
      image: image,
      prompt: _prompt,
      instruction: _instruction,
      jsonKeys: _keys,
      geminiSchema: _schema,
      maxTokens: 1500,
      clean: normalizeReceipt,
    );

int? _centavos(Object? value) {
  final pesos = switch (value) {
    num() => value.toDouble(),
    String() => jsNumber(value.replaceAll(RegExp(r'[^\d.]'), '')),
    _ => double.nan,
  };
  if (!pesos.isFinite || pesos <= 0) return null;
  final centavos = jsRound(pesos * 100);
  return centavos > 0 && centavos <= 100000000 ? centavos : null;
}

String _label(Object? value) =>
    value is String ? takeChars(collapseSpaces(value), 80) : '';

/// Cleans one AI reading; null when it is not a readable receipt.
Json? normalizeReceipt(Json answer) {
  if (answer['readable'] == false || answer['items'] is! List) return null;
  final items = <Json>[
    for (final row in answer.rows('items'))
      if (_label(row['name']).isNotEmpty && _centavos(row['price']) != null)
        <String, Object?>{
          'name': _label(row['name']),
          'priceCentavos': _centavos(row['price']),
        },
  ].take(60).toList();
  if (items.isEmpty) return null;
  final date = answer['date'];
  final store = _label(answer['store']);
  return <String, Object?>{
    'store': store.isEmpty ? null : store,
    'date': date is String && isoDatePattern.hasMatch(date.trim())
        ? date.trim()
        : null,
    'items': items,
    'totalCentavos': _centavos(answer['total']),
  };
}
