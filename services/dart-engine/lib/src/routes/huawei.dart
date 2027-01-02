import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:shelf/shelf.dart';

import '../data/energy_store.dart';
import '../data/health_link_store.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../security/crypto.dart';
import '../services/huawei_cloud.dart';
import '../services/huawei_sync_service.dart';

const String _purpose = 'huawei_health';

/// Huawei Health: sign-in, sync and movement (ADR-047, ADR-068).
void addHuaweiRoutes(ApiRoutes routes) {
  final services = routes.services;
  final config = services.config;
  final cloud = HuaweiCloud(config: config, client: services.client);
  final service = HuaweiSyncService(cloud);

  HuaweiLinkStore links(Call c) =>
      HuaweiLinkStore(c.serverDb, c.userId, c.now, c.config);
  EnergyStore energy(Call c) => EnergyStore(c.db, c.userId, c.now, c.config);
  Json status(Json? link) => <String, Object?>{
        'oauthConfigured': config.huaweiConfigured,
        'status': link?['status'] ?? 'disconnected',
        'scopes': link?['scopes'] ?? const <String>[],
        'lastSyncedAt': link?['lastSyncedAt'],
        'redirectUri': config.huaweiRedirectUri,
      };

  routes
    ..get(
      '/status',
      (c) async => ok(status(await links(c).link())),
      fail: const ApiError(
        500,
        'HUAWEI_STATUS_ERROR',
        'Could not check Huawei Health connection status right now.',
      ),
    )
    ..get('/auth-url', (c) {
      if (!config.huaweiConfigured) {
        throw const ApiError(
          400,
          'HUAWEI_NOT_CONFIGURED',
          'Add HUAWEI_CLIENT_ID and HUAWEI_CLIENT_SECRET in your server environment (Huawei AppGallery Connect Developer Sandbox) to enable direct cloud sync.',
        );
      }
      return ok(<String, Object?>{
        'authUrl': buildHuaweiAuthorizeUrl(
          clientId: config.huaweiClientId,
          redirectUri: config.huaweiRedirectUri,
          state: signOAuthState(
            c.userId,
            _purpose,
            config.healthTokenEncryptionKey,
            c.now,
          ),
        ),
        'scopes': huaweiMinScopes,
        'redirectUri': config.huaweiRedirectUri,
      });
    })
    ..get(
      '/callback',
      (c) async {
        final code = c.query('code')?.trim() ?? '';
        final state = c.query('state')?.trim() ?? '';
        if (code.isEmpty || state.isEmpty) {
          throw const ApiError(
            400,
            'INVALID_HUAWEI_CALLBACK',
            'Missing authorization code or state parameter.',
          );
        }
        final userId = verifyOAuthState(
            state, _purpose, config.healthTokenEncryptionKey, c.now);
        if (userId == null) {
          throw const ApiError(
            400,
            'INVALID_HUAWEI_STATE',
            'Huawei authorization link expired or is invalid. Please try connecting again.',
          );
        }
        final tokens = await cloud.exchangeCode(code, c.now);
        service.forgetRefusal(userId);
        await HuaweiLinkStore(c.serverDb, userId, c.now, config)
            .saveTokens(tokens, isNew: true);
        if ((c.request.headers['accept'] ?? '').contains('application/json')) {
          return ok(const <String, Object?>{'connected': true});
        }
        return Response.found(
          '${config.appUrl.replaceAll(RegExp(r'/+$'), '')}/?huawei=connected',
        );
      },
      fail: const ApiError(
        502,
        'HUAWEI_TOKEN_EXCHANGE_FAILED',
        'Could not complete Huawei Health sign-in right now.',
      ),
      open: true,
    )
    ..post(
      '/sync',
      (c) async {
        final asked = c.body.filled('date');
        return ok(
          await service.sync(
            links: links(c),
            energy: energy(c),
            endDate:
                asked != null && asked.compareTo(c.today) < 0 ? asked : c.today,
            days: c.body.numOrNull('days')?.toInt(),
            auto: c.body.flag('auto'),
          ),
        );
      },
      body: Fields(<String, Rule>{
        'date': dateText().optional,
        'days': const Number(whole: true, min: 1, max: 7).optional,
        'auto': const Flag().optional,
      }),
      invalid: (
        code: 'INVALID_SYNC_DATE',
        message: 'Use YYYY-MM-DD date format.'
      ),
      fail: const ApiError(
        502,
        'HUAWEI_SYNC_ERROR',
        'Could not pull data from Huawei Health right now. Try again shortly.',
      ),
    )
    ..get(
      '/movement',
      (c) async {
        final date = c.query('date') ?? '';
        if (!isoDateOnly.hasMatch(date)) {
          throw const ApiError(
            400,
            'VALIDATION_ERROR',
            'A valid date (YYYY-MM-DD) is required.',
          );
        }
        final year = date.substring(0, 4);
        final store = energy(c);
        final (days, activities, goal) = await (
          store.movement('$year-01-01', '$year-12-31'),
          store.activities('$year-01-01', '$year-12-31'),
          store.stepGoal(),
        ).wait;
        final day = days.where((d) => d['logDate'] == date).firstOrNull;
        double km(Set<String> kinds) {
          final meters = activities
              .where(
                  (a) => a['activityDate'] == date && kinds.contains(a['kind']))
              .fold<num>(
                  0, (sum, a) => sum + (a.numOrNull('distanceMeters') ?? 0));
          return jsRound(meters / 100) / 10;
        }

        return ok(<String, Object?>{
          'date': date,
          'day': day,
          'rings': day == null ? const <Json>[] : movementRings(day, goal),
          'today': <String, Object?>{
            'walkingKm': km(const <String>{'walk', 'hike'}),
            'runningKm': km(const <String>{'run'}),
          },
          'year': movementYearTotals(int.parse(year), days, activities, goal),
        });
      },
      fail: const ApiError(
        500,
        'HUAWEI_MOVEMENT_ERROR',
        'Could not load your movement right now.',
      ),
    )
    ..delete(
      '/disconnect',
      (c) async {
        await links(c).disconnect();
        return ok(status(null));
      },
      fail: const ApiError(
        500,
        'HUAWEI_DISCONNECT_ERROR',
        'Could not disconnect Huawei Health right now.',
      ),
    );
}
