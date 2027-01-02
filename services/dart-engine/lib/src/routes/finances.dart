import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/finance_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';

const ApiError _unexpected =
    ApiError(500, 'INTERNAL_ERROR', 'Unexpected finance error.');

const int _maxCentavos = 999999999999;
const String _wholeCentavos = 'Amount must be integer centavos.';
const String _tooLarge = 'Amount exceeds supported range.';

const Rule _positive = Number(
  whole: true,
  above: 0,
  max: _maxCentavos,
  wholeMessage: _wholeCentavos,
  minMessage: 'Amount must be greater than zero centavos.',
  maxMessage: _tooLarge,
);
const Rule _signed = Number(
  whole: true,
  min: -_maxCentavos,
  max: _maxCentavos,
  wholeMessage: _wholeCentavos,
);
final Rule _date = dateText('Date must use YYYY-MM-DD format.');
final Rule _time = Text(pattern: RegExp(r'^\d{2}:\d{2}(:\d{2})?$'));
final Rule _id = uuidText();

Rule _short(int max) => Text(trim: true, max: max).optional;
Rule _required(int max) => Text(trim: true, min: 1, max: max);

final Rule _accountBody = Fields(<String, Rule>{
  'name': _required(80),
  'nickname': _short(80),
  'type':
      const OneOf(<String>['bank', 'ewallet', 'digital_bank', 'cash_stash']),
  'openingBalanceCentavos': _signed.orElse(0),
  'last4': Text(
    trim: true,
    pattern: RegExp(r'^\d{1,4}$'),
    message: 'last4 may contain at most 4 digits.',
  ).optional,
  'cardColor': _short(24),
  'textColor': _short(24),
  'icon': _short(40),
});

final Rule _balanceBody = Fields(<String, Rule>{
  'targetBalanceCentavos': _signed,
  'confirmedDate': _date.optional,
  'note': _short(240),
});

final Rule _transactionBody = Fields(<String, Rule>{
  'accountId': _id.optional,
  'toAccountId': _id.optional,
  'type': const OneOf(<String>[
    'expense',
    'income',
    'transfer',
    'savings_deposit',
    'debt_payment',
    'adjustment',
  ]),
  'direction': const OneOf(<String>['inflow', 'outflow']),
  'amountCentavos': _positive,
  'description': _required(200),
  'merchant': _short(120),
  'category': Text(
    trim: true,
    lower: true,
    pattern: RegExp(r'^[a-z0-9_]{1,80}$'),
    message: 'Category must be a lowercase key.',
  ).orElse('others'),
  'date': _date.optional,
  'time': _time.optional,
  'note': _short(400),
  'source': const OneOf(<String>['manual', 'sms_paste', 'csv', 'system'])
      .orElse('manual'),
  'externalRef': _short(120),
});

const Rule _budgetBody = Fields(<String, Rule>{
  'weeklyBudgetCentavos': Number(
    whole: true,
    min: 0,
    max: _maxCentavos,
    wholeMessage: _wholeCentavos,
    minMessage: 'Amount cannot be negative.',
    maxMessage: _tooLarge,
  ),
});

final Rule _goalBody = Fields(<String, Rule>{
  'title': _required(100),
  'targetCentavos': _positive,
  'startDate': _date.optional,
  'deadline': _date,
  'backingAccount': _required(80),
  'containerSkin': const OneOf(<String>[
    'glass jar',
    'bamboo',
    'piggy bank',
    'treasure chest',
    'tin can',
  ]).orElse('glass jar'),
  'note': _short(300),
  'emoji': _short(16),
});

final Rule _depositBody = Fields(<String, Rule>{
  'amountCentavos': _positive,
  'date': _date.optional,
  'fromAccountName': _short(80),
  'fromAccountId': _id.optional,
  'backingAccountId': _id.optional,
  'externalRef': _short(120),
});

final Rule _withdrawalBody = Fields(<String, Rule>{
  'amountCentavos': _positive,
  'date': _date.optional,
  'toAccountName': _short(80),
  'toAccountId': _id.optional,
  'backingAccountId': _id.optional,
  'externalRef': _short(120),
});

final Rule _debtBody = Fields(<String, Rule>{
  'title': _required(120),
  'creditor': _short(100),
  'type': const OneOf(<String>['paylater', 'personal', 'loan', 'other'])
      .orElse('personal'),
  'totalCentavos': _positive,
  'dueDate': _date,
  'dueTime': _short(16),
  'remindersEnabled': const Flag().orElse(true),
  'notes': _short(400),
  'installmentCount': const Number(whole: true, min: 1, max: 120).optional,
});

final Rule _paymentBody = Fields(<String, Rule>{
  'amountCentavos': _positive,
  'date': _date.optional,
  'time': _time.optional,
  'channel': const OneOf(<String>['GCash', 'Maya', 'Bank', 'Cash', 'Other'])
      .orElse('GCash'),
  'paidFromAccount': _short(80),
  'accountId': _id.optional,
  'externalRef': _short(120),
});

void addFinanceRoutes(ApiRoutes routes) {
  FinanceStore store(Call c) => FinanceStore(c.db, c.userId, c.now);

  routes
    ..get('/snapshot', (c) async => ok(await store(c).snapshot()),
        fail: _unexpected)
    ..post(
      '/accounts',
      (c) async => ok(await store(c).createAccount(c.body), status: 201),
      body: _accountBody,
      fail: _unexpected,
    )
    ..post(
      '/accounts/<id>/balance',
      (c) async => ok(await store(c).adjustBalance(_idOf(c), c.body)),
      body: _balanceBody,
      fail: _unexpected,
    )
    ..post(
      '/transactions',
      (c) async => ok(await store(c).createTransaction(_keyed(c)), status: 201),
      body: _transactionBody,
      fail: _unexpected,
    )
    ..delete(
      '/transactions/<id>',
      (c) async {
        final id = _idOf(c);
        if (!await store(c).deleteTransaction(id)) {
          throw const ApiError(
            404,
            'TRANSACTION_NOT_FOUND',
            'Transaction not found.',
          );
        }
        return ok(<String, Object?>{'deleted': true, 'id': id});
      },
      fail: _unexpected,
    )
    ..put(
      '/budget',
      (c) async {
        await store(c).updateWeeklyBudget(c.body.whole('weeklyBudgetCentavos'));
        return ok(c.body);
      },
      body: _budgetBody,
      fail: _unexpected,
    )
    ..post(
      '/goals',
      (c) async => ok(await store(c).createGoal(c.body), status: 201),
      body: _goalBody,
      fail: _unexpected,
    )
    ..post(
      '/goals/<id>/deposits',
      (c) async => ok(await store(c).deposit(_idOf(c), _keyed(c)), status: 201),
      body: _depositBody,
      fail: _unexpected,
    )
    ..post(
      '/goals/<id>/withdrawals',
      (c) async =>
          ok(await store(c).withdraw(_idOf(c), _keyed(c)), status: 201),
      body: _withdrawalBody,
      fail: _unexpected,
    )
    ..post(
      '/debts',
      (c) async => ok(await store(c).createDebt(c.body), status: 201),
      body: _debtBody,
      fail: _unexpected,
    )
    ..post(
      '/debts/<id>/payments',
      (c) async => ok(await store(c).payDebt(_idOf(c), _keyed(c)), status: 201),
      body: _paymentBody,
      fail: _unexpected,
    );
}

String _idOf(Call c) {
  final id = c.param('id');
  if (isUuid(id)) return id;
  throw validationError(
    const <Issue>[
      Issue(<String>['id'], 'Invalid resource identifier.')
    ],
  );
}

/// The `Idempotency-Key` is saved with the money change, so the database
/// refuses a repeat even after a restart.
Json _keyed(Call c) {
  final key = c.request.headers['idempotency-key']?.trim();
  return <String, Object?>{'externalRef': key, ...c.body};
}
