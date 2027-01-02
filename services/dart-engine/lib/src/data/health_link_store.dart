import 'package:chestlist_dart/chestlist_dart.dart';

import '../config.dart';
import '../middleware/internal_auth.dart';
import '../security/crypto.dart';
import 'store.dart';
import 'supabase.dart';

/// Huawei sign-in tokens, encrypted. No user may read this table, so it is
/// opened with the server connection.
class HuaweiLinkStore extends Store {
  HuaweiLinkStore(super.db, super.userId, super.now, ServerConfig config)
      : _key = config.healthTokenEncryptionKey;

  final String _key;

  Where get _link => <String, Object>{...mine, 'provider': 'huawei_health'};

  Future<Json?> link() async {
    final row = await db.find('health_integrations', _link);
    return row == null
        ? null
        : <String, Object?>{
            'status': row.filled('status') ?? 'disconnected',
            'accessToken':
                openText(row.filled('access_token_ciphertext'), _key),
            'refreshToken':
                openText(row.filled('refresh_token_ciphertext'), _key),
            'tokenExpiresAt': row.filled('token_expires_at'),
            'scopes': row.texts('scopes'),
            'lastSyncedAt': row.filled('last_synced_at'),
            'connectedAt': row.filled('created_at'),
          };
  }

  /// [isNew] on a fresh sign-in: Huawei shares nothing from before it (ADR-068).
  Future<void> saveTokens(Json tokens, {bool isNew = false}) async {
    final refresh =
        tokens.filled('refreshToken') ?? (await link())?.filled('refreshToken');
    await db.upsert(
      'health_integrations',
      <String, Object?>{
        'user_id': userId,
        'provider': 'huawei_health',
        'status': 'connected',
        'access_token_ciphertext':
            encryptText(tokens.text('accessToken'), _key),
        'refresh_token_ciphertext':
            refresh == null ? null : encryptText(refresh, _key),
        'token_expires_at': tokens['tokenExpiresAt'],
        'scopes': tokens['scopes'],
        'updated_at': nowIso,
        if (isNew) 'created_at': nowIso,
      },
      onConflict: 'user_id,provider',
    );
  }

  Future<void> _change(Json values) => db.update(
        'health_integrations',
        _link,
        <String, Object?>{...values, 'updated_at': nowIso},
      );

  Future<void> askToReconnect() =>
      _change(const <String, Object?>{'status': 'reconnect_required'});

  Future<void> markSynced() =>
      _change(<String, Object?>{'last_synced_at': nowIso});

  Future<void> disconnect() => _change(const <String, Object?>{
        'status': 'disconnected',
        'access_token_ciphertext': null,
        'refresh_token_ciphertext': null,
        'token_expires_at': null,
        'scopes': <String>[],
      });
}

/// Tokens an Android automation app sends with health data (ADR-018). Only
/// their hash is kept.
class HealthSyncTokenStore extends Store {
  const HealthSyncTokenStore(super.db, super.userId, super.now);

  Where get _active => <String, Object>{...mine, 'revoked_at': isNull};

  Future<Json?> current() async =>
      _show(await db.find('health_sync_tokens', _active));

  /// Replaces the token. The plain one is in the answer, this once only.
  Future<Json> create() async {
    final token = 'cl_hs_${toHex(randomBytes(24))}';
    final row = await db.upsert(
      'health_sync_tokens',
      <String, Object?>{
        'user_id': userId,
        'token_hash': sha256Hex(token),
        'token_prefix': '${token.substring(0, 12)}••••',
        'last_synced_at': null,
        'created_at': nowIso,
        'revoked_at': null,
      },
      onConflict: 'user_id',
    );
    return <String, Object?>{'token': token, ..._show(row)!};
  }

  Future<void> revoke() => db.update(
        'health_sync_tokens',
        mine,
        <String, Object?>{'revoked_at': nowIso},
      );

  Future<void> markSynced() => db.update(
        'health_sync_tokens',
        _active,
        <String, Object?>{'last_synced_at': nowIso},
      );

  static Json? _show(Json? row) => row == null
      ? null
      : <String, Object?>{
          'tokenPrefix': '${row['token_prefix']}',
          'lastSyncedAt': row.filled('last_synced_at'),
        };

  /// Whose token this is.
  static Future<String?> ownerOf(Db serverDb, String token) async {
    final hash = sha256Hex(token.trim());
    final row = await serverDb.find(
      'health_sync_tokens',
      <String, Object>{'token_hash': hash, 'revoked_at': isNull},
      columns: 'user_id,token_hash',
    );
    return row != null && constantTimeEquals(row.text('token_hash'), hash)
        ? '${row['user_id']}'
        : null;
  }
}
