library;

import 'dates.dart';
import 'js_compat.dart';

/// Maps finance columns to and from the API contract.

String normalizeDebtType(Object? raw) =>
    switch ('${raw ?? ''}'.trim().toLowerCase()) {
      'paylater' || 'pay later' => 'Pay later',
      'loan' => 'Loan',
      'other' => 'Other',
      _ => 'Personal',
    };

String? _isoDay(String? raw) {
  final day = takeChars((raw ?? '').trim(), 10);
  return isoDatePattern.hasMatch(day) ? day : null;
}

/// The latest day a balance was confirmed, from either column, then the
/// fallbacks, then the day the account was created.
String pickLatestConfirmationDate({
  String? balanceConfirmedAt,
  String? lastConfirmedDate,
  String? fallbackDate,
  String? latestAdjustmentDate,
  required String createdDate,
}) {
  final at = DateTime.tryParse((balanceConfirmedAt ?? '').trim());
  final fromTimestamp = at == null ? null : manilaDateOf(at);
  final fromDate = _isoDay(lastConfirmedDate);
  final confirmed = fromTimestamp != null && fromDate != null
      ? (fromTimestamp.compareTo(fromDate) >= 0 ? fromTimestamp : fromDate)
      : fromTimestamp ?? fromDate;
  return confirmed ??
      _isoDay(fallbackDate) ??
      _isoDay(latestAdjustmentDate) ??
      createdDate;
}

/// `transactions.direction`: `in` or `out` for adjustments, NULL for the rest.
String? toDbTransactionDirection(String type, String direction) =>
    type.trim().toLowerCase() != 'adjustment'
        ? null
        : direction == 'inflow'
            ? 'in'
            : 'out';

/// When the column is NULL only `income` is money in.
String fromDbTransactionDirection(Object? dbDirection, Object? dbType) =>
    switch ('${dbDirection ?? ''}'.trim().toLowerCase()) {
      'in' || 'inflow' => 'inflow',
      'out' || 'outflow' => 'outflow',
      _ => '${dbType ?? ''}'.trim().toLowerCase() == 'income'
          ? 'inflow'
          : 'outflow',
    };
