import 'dart:math';

import 'package:chestlist_dart/chestlist_dart.dart';

import '../http/json.dart';
import 'supabase.dart';

const int _defaultWeeklyBudgetCentavos = 500000;

/// Accounts, transactions, goals and debts, read and written as the signed-in
/// user. Changes that touch more than one row run inside one database function.
class FinanceStore {
  FinanceStore(this._db, this._userId, this._now);

  final Db _db;
  final String _userId;
  final DateTime _now;

  String get _today => manilaDateOf(_now);
  Where get _mine => <String, Object>{'user_id': _userId};

  Future<Json> snapshot() => _guard(() async {
        final profileRead = _db
            .find('profiles', <String, Object>{'id': _userId},
                columns: 'weekly_budget_centavos')
            .catchError((Object _) => null, test: (error) => error is DbError);
        final results = await Future.wait(<Future<List<Json>>>[
          _db.select('accounts', _mine, order: 'sort_order.asc'),
          // All of it: balances are added up from the full history.
          _db.selectAll(
            'transactions',
            <String, Object>{..._mine, 'deleted_at': isNull},
            order: 'occurred_at.desc,id.desc',
          ),
          _db.select('savings_goals', _mine, order: 'created_at.desc'),
          _db.selectAll('goal_deposits', _mine,
              order: 'created_at.desc,id.desc'),
          _db.select('debts', _mine, order: 'due_date.asc'),
          _db.selectAll('debt_payments', _mine,
              order: 'created_at.desc,id.desc'),
        ]);
        final [
          accountRows,
          transactionRows,
          goalRows,
          depositRows,
          debtRows,
          paymentRows
        ] = results;
        final profile = await profileRead;

        final transactions = transactionRows.map(_transaction).toList();
        final deltas = _accountDeltas(transactions);
        final accounts = <Json>[
          for (final row in accountRows)
            _account(row, deltas['${row['id']}'] ?? 0),
        ];
        final deposits = _group(depositRows.map(_deposit), 'goalId');
        final goals = <Json>[
          for (final row in goalRows)
            _goal(row, deposits['${row['id']}'] ?? <Json>[]),
        ];
        final payments = _group(paymentRows.map(_payment), 'debtId');
        final debts = <Json>[
          for (final row in debtRows)
            _debt(row, payments['${row['id']}'] ?? <Json>[]),
        ];

        return <String, Object?>{
          'weeklyBudgetCentavos': _centavos(
              profile?['weekly_budget_centavos'] ??
                  _defaultWeeklyBudgetCentavos),
          'totalBalanceCentavos': _sum(
              accounts.where((a) => !a.flag('isArchived')), 'balanceCentavos'),
          'totalDebtRemainingCentavos': _sum(
              debts.where((d) => !d.flag('isArchived')), 'remainingCentavos'),
          'totalSavingsCentavos': _sum(goals, 'savedCentavos'),
          'accounts': accounts,
          'transactions': transactions,
          'goals': goals,
          'debts': debts,
        };
      });

  Future<Json> createAccount(Json input) => _guard(
        () async => _account(
          await _db.insert('accounts', <String, Object?>{
            'user_id': _userId,
            'name': input['name'],
            'nickname': input['nickname'],
            'type': input['type'],
            'opening_balance_centavos': input['openingBalanceCentavos'],
            'last4': input['last4'],
            'card_color': input['cardColor'] ?? '#F3DFD8',
            'text_color': input['textColor'] ?? '#2B211E',
            'icon': input['icon'],
            'last_confirmed_date': _today,
          }),
          0,
        ),
      );

  Future<Json> adjustBalance(String accountId, Json input) async {
    final row = await _rpc('adjust_account_balance_atomic', <String, Object?>{
      'p_account_id': accountId,
      'p_target_balance_centavos': input['targetBalanceCentavos'],
      'p_confirmed_date': input['confirmedDate'] ?? _today,
      'p_note': input['note'] ?? 'Manual balance confirmation',
    });
    return <String, Object?>{
      'adjustmentTransactionId': row.filled('adjustment_transaction_id'),
      'previousBalanceCentavos': _centavos(row['previous_balance_centavos']),
      'newBalanceCentavos': _centavos(
          row['new_balance_centavos'] ?? input['targetBalanceCentavos']),
      'deltaCentavos': _centavos(row['delta_centavos']),
    };
  }

  Future<Json> createTransaction(Json input) => _guard(() async {
        final reference = input.filled('externalRef');
        if (reference != null) {
          final saved = await _db.find('transactions', <String, Object>{
            ..._mine,
            'external_ref': reference,
            'deleted_at': isNull,
          });
          if (saved != null) return _transaction(saved);
        }
        return _transaction(
          await _db.insert('transactions', <String, Object?>{
            'user_id': _userId,
            'account_id': input['accountId'],
            'to_account_id': input['toAccountId'],
            'type': input['type'],
            'direction': toDbTransactionDirection(
              input.text('type'),
              input.text('direction'),
            ),
            'amount_centavos': input['amountCentavos'],
            'description': input['description'],
            'merchant': input['merchant'],
            'category': input['category'],
            'source': input['source'],
            'external_ref': input['externalRef'],
            'note': input['note'],
            'occurred_at': _manilaIso(
              input.textOrNull('date') ?? _today,
              input.textOrNull('time'),
            ),
          }),
        );
      });

  Future<bool> deleteTransaction(String id) => _guard(
        () async => (await _db.update(
          'transactions',
          <String, Object>{..._mine, 'id': id, 'deleted_at': isNull},
          <String, Object?>{'deleted_at': isoMillis(_now)},
        ))
            .isNotEmpty,
      );

  Future<void> updateWeeklyBudget(int centavos) => _guard(
        () => _db.update(
          'profiles',
          <String, Object>{'id': _userId},
          <String, Object?>{'weekly_budget_centavos': centavos},
        ),
      );

  Future<Json> createGoal(Json input) => _guard(
        () async => <String, Object?>{
          ..._goal(
            await _db.insert('savings_goals', <String, Object?>{
              'user_id': _userId,
              'title': input['title'],
              'target_centavos': input['targetCentavos'],
              'start_date': input['startDate'] ?? _today,
              'deadline': input['deadline'],
              'backing_account': input['backingAccount'],
              'container_skin': input['containerSkin'],
              'note': input['note'],
              'emoji': input['emoji'],
              'created_at': _now.millisecondsSinceEpoch,
            }),
            <Json>[],
          ),
          'isCompleted': false,
        },
      );

  Future<Json> deposit(String goalId, Json input) async {
    final row = await _rpc('record_goal_deposit_atomic', <String, Object?>{
      'p_goal_id': goalId,
      'p_amount_centavos': input['amountCentavos'],
      'p_deposit_date': input['date'] ?? _today,
      'p_from_account_name': input['fromAccountName'],
      'p_from_account_id': input['fromAccountId'],
      'p_backing_account_id': input['backingAccountId'],
      'p_external_ref': input['externalRef'],
    });
    return <String, Object?>{
      'depositId': '${row['deposit_id']}',
      ..._goalResult(row)
    };
  }

  Future<Json> withdraw(String goalId, Json input) async {
    final row = await _rpc('record_goal_withdrawal_atomic', <String, Object?>{
      'p_goal_id': goalId,
      'p_amount_centavos': input['amountCentavos'],
      'p_withdrawal_date': input['date'] ?? _today,
      'p_to_account_name': input['toAccountName'],
      'p_to_account_id': input['toAccountId'],
      'p_backing_account_id': input['backingAccountId'],
      'p_external_ref': input['externalRef'],
    });
    return <String, Object?>{
      'withdrawalId': '${row['withdrawal_id']}',
      ..._goalResult(row),
    };
  }

  Future<Json> createDebt(Json input) => _guard(
        () async => <String, Object?>{
          ..._debt(
            await _db.insert('debts', <String, Object?>{
              'user_id': _userId,
              'title': input['title'],
              'creditor': input['creditor'],
              'type': input['type'],
              'total_centavos': input['totalCentavos'],
              'due_date': input['dueDate'],
              'due_time': input['dueTime'],
              'reminders_enabled': input['remindersEnabled'],
              'notes': input['notes'],
              'installment_count': input['installmentCount'],
              'created_at': _now.millisecondsSinceEpoch,
            }),
            <Json>[],
          ),
          'isArchived': false,
          'wasCompleted': false,
        },
      );

  Future<Json> payDebt(String debtId, Json input) async {
    final row = await _rpc('record_debt_payment_atomic', <String, Object?>{
      'p_debt_id': debtId,
      'p_amount_centavos': input['amountCentavos'],
      'p_payment_date': input['date'] ?? _today,
      'p_payment_time': input['time'],
      'p_channel': input['channel'],
      'p_paid_from_account': input['paidFromAccount'],
      'p_account_id': input['accountId'],
      'p_external_ref': input['externalRef'],
    });
    return <String, Object?>{
      'paymentId': '${row['payment_id']}',
      'transactionId': row.filled('transaction_id'),
      'remainingCentavos': _centavos(row['remaining_centavos']),
      'debtSettled': row.flag('debt_settled'),
    };
  }

  Future<Json> _rpc(String name, Json args) => _guard(() async {
        final result = await _db.rpc(name, args);
        final row = result is List ? result.firstOrNull : result;
        return row is Json ? row : <String, Object?>{};
      });
}

int _centavos(Object? value) => value == null ? 0 : jsNumber(value).toInt();

int _sum(Iterable<Json> rows, String key) =>
    rows.fold<int>(0, (total, row) => total + _centavos(row[key]));

Map<String, List<Json>> _group(Iterable<Json> rows, String key) {
  final groups = <String, List<Json>>{};
  for (final row in rows) {
    groups.putIfAbsent('${row[key]}', () => <Json>[]).add(row);
  }
  return groups;
}

/// What the history adds to or takes from each account.
Map<String, int> _accountDeltas(List<Json> transactions) {
  final deltas = <String, int>{};
  void move(Object? account, int centavos) {
    if (account != null) {
      deltas.update('$account', (v) => v + centavos, ifAbsent: () => centavos);
    }
  }

  for (final tx in transactions) {
    final amount = tx.whole('amountCentavos');
    move(tx['accountId'], tx['direction'] == 'inflow' ? amount : -amount);
    if (tx['toAccountId'] != tx['accountId']) move(tx['toAccountId'], amount);
  }
  return deltas;
}

String _manilaIso(String date, String? time) {
  final clock = time ?? '12:00:00';
  final full = clock.length == 5 ? '$clock:00' : clock;
  return isoMillis(DateTime.parse('${date}T$full+08:00'));
}

Json _account(Json row, int delta) {
  final opening = _centavos(row['opening_balance_centavos']);
  return <String, Object?>{
    'id': '${row['id']}',
    'name': '${row['name']}',
    'nickname': row.filled('nickname'),
    'type': row['type'],
    'openingBalanceCentavos': opening,
    'balanceCentavos': opening + delta,
    'last4': row.filled('last4'),
    'cardColor': row.filled('card_color'),
    'textColor': row.filled('text_color'),
    'icon': row.filled('icon'),
    'lastConfirmedDate': row.filled('last_confirmed_date'),
    'isArchived': row.flag('is_archived'),
    'sortOrder': _centavos(row['sort_order']),
  };
}

Json _transaction(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'accountId': row.filled('account_id'),
      'toAccountId': row.filled('to_account_id'),
      'type': '${row['type']}',
      'direction': fromDbTransactionDirection(row['direction'], row['type']),
      'amountCentavos': _centavos(row['amount_centavos']),
      'description': '${row['description']}',
      'merchant': row.filled('merchant'),
      'category': row.filled('category') ?? 'others',
      'source': row.filled('source') ?? 'manual',
      'externalRef': row.filled('external_ref'),
      'note': row.filled('note'),
      'occurredAt': '${row['occurred_at']}',
    };

Json _deposit(Json row) {
  final kind = row['kind'] == 'withdrawal' ? 'withdrawal' : 'deposit';
  return <String, Object?>{
    'id': '${row['id']}',
    'goalId': '${row['goal_id']}',
    'amountCentavos':
        signedGoalMovementCentavos(_centavos(row['amount_centavos']), kind),
    'kind': kind,
    'date': '${row['date']}',
    'fromAccount': row.filled('from_account'),
    'transactionId': row.filled('transaction_id'),
    'externalRef': row.filled('external_ref'),
    'createdAt': _centavos(row['created_at']),
  };
}

Json _goal(Json row, List<Json> deposits) {
  final saved = _sum(deposits, 'amountCentavos');
  final target = _centavos(row['target_centavos']);
  return <String, Object?>{
    'id': '${row['id']}',
    'title': '${row['title']}',
    'targetCentavos': target,
    'savedCentavos': saved,
    'startDate': '${row['start_date']}',
    'deadline': '${row['deadline']}',
    'backingAccount': '${row['backing_account']}',
    'containerSkin': '${row['container_skin'] ?? 'glass jar'}',
    'isCompleted': row.flag('is_completed') || saved >= target,
    'note': row.filled('note'),
    'emoji': row.filled('emoji'),
    'deposits': deposits,
  };
}

Json _goalResult(Json row) => <String, Object?>{
      'transactionId': row.filled('transaction_id'),
      'totalSavedCentavos': _centavos(row['total_saved_centavos']),
      'goalCompleted': row.flag('goal_completed'),
    };

Json _payment(Json row) => <String, Object?>{
      'id': '${row['id']}',
      'debtId': '${row['debt_id']}',
      'amountCentavos': _centavos(row['amount_centavos']),
      'date': '${row['date']}',
      'time': row.filled('time'),
      'channel': '${row['channel'] ?? 'GCash'}',
      'paidFromAccount': row.filled('paid_from_account'),
      'transactionId': row.filled('transaction_id'),
      'externalRef': row.filled('external_ref'),
      'createdAt': _centavos(row['created_at']),
    };

Json _debt(Json row, List<Json> payments) {
  final total = _centavos(row['total_centavos']);
  final paid = _sum(payments, 'amountCentavos');
  final remaining = max(total - paid, 0);
  return <String, Object?>{
    'id': '${row['id']}',
    'title': '${row['title']}',
    'creditor': row.filled('creditor'),
    'type': '${row['type']}',
    'totalCentavos': total,
    'paidCentavos': paid,
    'remainingCentavos': remaining,
    'dueDate': '${row['due_date']}',
    'dueTime': row.filled('due_time'),
    'remindersEnabled': row.flag('reminders_enabled'),
    'notes': row.filled('notes'),
    'isArchived': row.flag('is_archived'),
    'wasCompleted': row.flag('was_completed') || remaining == 0,
    'installmentCount': row['installment_count'] == null
        ? null
        : _centavos(row['installment_count']),
    'payments': payments,
  };
}

Future<T> _guard<T>(Future<T> Function() action) async {
  try {
    return await action();
  } on DbError catch (error) {
    throw _explain(error);
  }
}

const Map<String, ApiError> _domainErrors = <String, ApiError>{
  'OVERPAYMENT_NOT_ALLOWED': ApiError(
    422,
    'OVERPAYMENT_NOT_ALLOWED',
    "That's more than what's left on this debt.",
  ),
  'INSUFFICIENT_SAVINGS': ApiError(
    422,
    'INSUFFICIENT_SAVINGS',
    "That's more than this goal has saved.",
  ),
  'ACCOUNT_NOT_FOUND':
      ApiError(404, 'ACCOUNT_NOT_FOUND', 'Account does not exist.'),
  'GOAL_NOT_FOUND':
      ApiError(404, 'GOAL_NOT_FOUND', 'Savings goal does not exist.'),
  'DEBT_NOT_FOUND':
      ApiError(404, 'DEBT_NOT_FOUND', 'Obligation does not exist.'),
  'INVALID_AMOUNT': ApiError(
    422,
    'INVALID_AMOUNT',
    'Amount must be greater than zero centavos.',
  ),
};

ApiError _explain(DbError error) {
  for (final MapEntry(:key, :value) in _domainErrors.entries) {
    if (error.message.contains(key)) return value;
  }
  if (error.code == 'PGRST202' ||
      error.code == '42883' ||
      error.message.contains('Could not find the function')) {
    return const ApiError(
      501,
      'RPC_NOT_DEPLOYED',
      'Atomic finance SQL migration is not deployed on this database yet.',
    );
  }
  return error.isDuplicate
      ? const ApiError(409, 'CONFLICT', 'A matching record already exists.')
      : const ApiError(500, 'DATABASE_ERROR', 'Could not save finance change.');
}
