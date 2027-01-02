import 'dart:convert';

import 'package:chestlist_dart/chestlist_dart.dart';

import '../config.dart';
import '../http/json.dart';
import '../security/crypto.dart';
import 'store.dart';
import 'supabase.dart';

/// Reminder settings, and the money figures reminders mention.
class ReminderStore extends Store {
  const ReminderStore(super.db, super.userId, super.now);

  Future<Json> settings() async => normalizeReminderSettings(
        (await db.find('reminder_settings', mine,
            columns: 'settings'))?['settings'],
      );

  Future<Json> saveSettings(Json settings) async {
    final clean = normalizeReminderSettings(settings);
    await db.upsert(
      'reminder_settings',
      <String, Object?>{
        'user_id': userId,
        'settings': clean,
        'updated_at': nowIso
      },
      onConflict: 'user_id',
    );
    return clean;
  }

  /// Debts with a due date that still want reminders.
  Future<List<Json>> openDebts() async {
    final (debts, payments) = await (
      db.select('debts', mine),
      db.selectAll(
        'debt_payments',
        mine,
        columns: 'id,debt_id,amount_centavos',
        order: 'id.asc',
      ),
    ).wait;
    final paid = <Object?, int>{};
    for (final payment in payments) {
      paid.update(
        payment['debt_id'],
        (sum) => sum + payment.whole('amount_centavos'),
        ifAbsent: () => payment.whole('amount_centavos'),
      );
    }
    final date = RegExp(r'^\d{4}-\d{2}-\d{2}');
    return <Json>[
      for (final debt in debts)
        if (date.hasMatch(debt.text('due_date')) &&
            !debt.flag('is_archived') &&
            !debt.flag('was_completed') &&
            debt['reminders_enabled'] != false)
          <String, Object?>{
            'id': debt['id'],
            'title': takeChars(debt.textOrNull('title') ?? 'A debt', 60),
            'remainingCentavos': _atLeastZero(
                debt.whole('total_centavos') - (paid[debt['id']] ?? 0)),
            'dueDate': takeChars(debt.text('due_date'), 10),
          },
    ];
  }

  static int _atLeastZero(int value) => value < 0 ? 0 : value;

  /// Spending from [monday] until the end of [lastDay], in Manila.
  Future<int> spentBetween(String monday, String lastDay) async {
    final rows = await db.selectAll(
      'transactions',
      <String, Object>{
        ...mine,
        'type': 'expense',
        'deleted_at': isNull,
        'occurred_at': <Op>[
          atLeast('${monday}T00:00:00+08:00'),
          below('${addCalendarDays(lastDay, 1)}T00:00:00+08:00'),
        ],
      },
      columns: 'id,amount_centavos',
      order: 'id.asc',
    );
    return rows.fold<int>(0, (sum, row) => sum + row.whole('amount_centavos'));
  }

  Future<int?> weeklyBudget() async {
    final row = await db.find(
      'profiles',
      <String, Object>{'id': userId},
      columns: 'weekly_budget_centavos',
    );
    final budget = row?.whole('weekly_budget_centavos') ?? 0;
    return budget > 0 ? budget : null;
  }
}

/// Phones and browsers that get reminders, and what was already sent. No user
/// may read these tables; addresses are encrypted.
class DeviceStore {
  const DeviceStore(this._serverDb, this._config, this._now);

  final Db _serverDb;
  final ServerConfig _config;
  final DateTime _now;

  Future<void> add(String userId, Json subscription, String label) =>
      _serverDb.upsert(
        'push_subscriptions',
        <String, Object?>{
          'user_id': userId,
          'endpoint_hash': sha256Hex(subscription.text('endpoint')),
          'subscription_ciphertext':
              encryptText(jsonEncode(subscription), _config.diaryEncryptionKey),
          'device_label': takeChars(label, 60),
          'failure_count': 0,
        },
        onConflict: 'endpoint_hash',
      );

  Future<void> remove(String userId, String endpoint) => _serverDb.delete(
        'push_subscriptions',
        <String, Object>{
          'user_id': userId,
          'endpoint_hash': sha256Hex(endpoint)
        },
      );

  /// Devices whose address can be read; after a key change the person turns
  /// reminders on again.
  Future<List<({String id, int failures, Json subscription})>> of(
    String userId,
  ) async =>
      <({String id, int failures, Json subscription})>[
        for (final row in await _serverDb.select(
          'push_subscriptions',
          <String, Object>{'user_id': userId},
        ))
          if (_read(row.filled('subscription_ciphertext'))
              case final Json saved)
            (
              id: '${row['id']}',
              failures: row.whole('failure_count'),
              subscription: saved,
            ),
      ];

  Json? _read(String? saved) {
    try {
      final text = openText(saved, _config.diaryEncryptionKey);
      final value = text == null ? null : decodeJson(text);
      return value is Json ? value : null;
    } on FormatException {
      return null;
    }
  }

  Future<List<String>> people() async => (await _serverDb.selectAll(
        'push_subscriptions',
        const <String, Object>{},
        columns: 'id,user_id',
        order: 'id.asc',
      ))
          .map((row) => '${row['user_id']}')
          .toSet()
          .toList();

  Future<void> markSent(String id) => _serverDb.update(
        'push_subscriptions',
        <String, Object>{'id': id},
        <String, Object?>{'last_sent_at': isoMillis(_now), 'failure_count': 0},
      );

  /// Ten failures in a row mean the device is gone in practice.
  Future<void> markFailed(String id, int failuresBefore,
      {required bool gone}) async {
    final where = <String, Object>{'id': id};
    if (gone || failuresBefore + 1 >= 10) {
      await _serverDb.delete('push_subscriptions', where);
    } else {
      await _serverDb.update(
        'push_subscriptions',
        where,
        <String, Object?>{'failure_count': failuresBefore + 1},
      );
    }
  }

  Future<Set<String>> sentKeys(String userId, List<String> keys) async =>
      <String>{
        if (keys.isNotEmpty)
          for (final row in await _serverDb.select(
            'reminder_log',
            <String, Object>{'user_id': userId, 'reminder_key': oneOf(keys)},
            columns: 'reminder_key',
          ))
            '${row['reminder_key']}',
      };

  /// Remembers what was sent, for 40 days.
  Future<void> logSent(String userId, List<String> keys) async {
    if (keys.isEmpty) return;
    await _serverDb.upsertAll(
      'reminder_log',
      <Json>[
        for (final key in keys)
          <String, Object?>{'user_id': userId, 'reminder_key': key},
      ],
      onConflict: 'user_id,reminder_key',
      keepExisting: true,
    );
    await _serverDb.delete('reminder_log', <String, Object>{
      'sent_at': below(isoMillis(_now.subtract(const Duration(days: 40)))),
    });
  }

  Future<String?> cronToken() async => (await _serverDb.find(
        'app_secrets',
        const <String, Object>{'name': 'reminders_cron_token'},
        columns: 'value',
      ))
          ?.filled('value');
}
