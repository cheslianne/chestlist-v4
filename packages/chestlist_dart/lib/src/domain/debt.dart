library;

import 'dart:math' as math;

import 'dates.dart';
import 'js_compat.dart';

/// Debt payment rules (R-17 to R-19) and payment channels.

/// Why a payment is refused, or null when it is fine.
String? validateDebtPaymentAmount(int paymentCentavos, int remainingCentavos) {
  if (paymentCentavos <= 0) return 'Payment amount must be greater than ₱0.';
  if (paymentCentavos > math.max(0, remainingCentavos)) {
    return 'Payment cannot exceed the remaining balance.';
  }
  return null;
}

Json computeDebtStatus({
  required int totalCentavos,
  required int paidCentavos,
  required String dueDate,
  required String todayDate,
}) {
  final total = math.max(1, totalCentavos);
  final paid = math.max(0, math.min(total, paidCentavos));
  final remaining = total - paid;
  final daysLeft = diffCalendarDays(todayDate, dueDate);
  final open = remaining > 0;
  final isOverdue = open && daysLeft < 0;
  final isDueSoon = open && daysLeft >= 0 && daysLeft <= 3;
  return <String, Object?>{
    'paidCentavos': paid,
    'remainingCentavos': remaining,
    'percentagePaid': open ? math.min(100, jsRound(paid / total * 100)) : 100,
    'daysLeft': daysLeft,
    'status': !open
        ? 'paid'
        : isOverdue
            ? 'overdue'
            : isDueSoon
                ? 'due soon'
                : 'active',
    'isDueToday': open && daysLeft == 0,
    'isDueSoon': isDueSoon,
    'isOverdue': isOverdue,
  };
}

String _accountTypeKey(String? type) =>
    switch ((type ?? '').trim().toLowerCase()) {
      'cash' || 'cash_stash' || 'cash stash' => 'cash_stash',
      'digital bank' || 'digital_bank' => 'digital_bank',
      'bank' || 'bank account' => 'bank',
      _ => 'ewallet',
    };

String getChannelDisplayLabel(String channel) => switch (channel) {
      'Bank' => 'Bank Transfer',
      'Cash' => 'Cash on Hand',
      _ => channel,
    };

/// The payment channel an account (`name`, `type`) can pay through.
String getMatchingChannelForAccount(Json account) {
  final type = _accountTypeKey(account.textOrNull('type'));
  if (type == 'cash_stash') return 'Cash';
  if (type == 'bank' || type == 'digital_bank') return 'Bank';
  final name = account.text('name').trim().toLowerCase();
  if (name.contains('gcash')) return 'GCash';
  if (name.contains('maya')) return 'Maya';
  return 'Other';
}

bool doesAccountMatchChannel(Json account, String channel) =>
    channel == 'Other' || getMatchingChannelForAccount(account) == channel;

List<Json> filterAccountsByChannel(Iterable<Json> accounts, String channel) =>
    accounts.where((a) => doesAccountMatchChannel(a, channel)).toList();

/// Why [account] can't pay through [channel], or null when it can.
String? validatePaymentChannelAccountMatch(String channel, Json? account) {
  if (account == null || doesAccountMatchChannel(account, channel)) return null;
  final kind = switch (_accountTypeKey(account.textOrNull('type'))) {
    'cash_stash' => 'a cash account',
    'bank' => 'a bank account',
    'digital_bank' => 'a digital bank account',
    _ => 'an e-wallet',
  };
  final rule = switch (channel) {
    'Cash' => 'Choose Cash only for a cash account, or change the account.',
    'Bank' =>
      'Choose Bank Transfer only for a bank or digital bank account, or change the account.',
    'GCash' => 'Choose GCash only for a GCash e-wallet, or change the account.',
    _ => 'Choose Maya only for a Maya e-wallet, or change the account.',
  };
  final label = channel == 'Bank' ? 'Bank Transfer' : channel;
  return "${account.text('name')} is $kind, so it can't be paid through $label. $rule";
}
