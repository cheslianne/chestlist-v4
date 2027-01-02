import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf.dart';
import 'package:shelf_router/shelf_router.dart';

import '../config.dart';
import '../http/api.dart';
import '../http/json.dart';

void addHealthRoutes(Services services, Router router) {
  final config = services.config;
  router
    ..get(
        '/api/health',
        (Request _) => jsonResponse(<String, Object?>{
              'ok': true,
              'runtime': 'dart-aot',
              'dartEngineConfigured': true,
              'geminiConfigured': config.geminiApiKey.isNotEmpty,
              'supabaseServerConfigured': config.supabaseUrl.isNotEmpty &&
                  config.supabaseServiceRoleKey.isNotEmpty,
              'huaweiOAuthConfigured': config.huaweiConfigured,
              'model': config.geminiPrimaryModel,
              'fallbackModel': config.geminiSecondaryModel,
            }))
    ..get('/api/health/ready', (Request _) async {
      // This server keeps nothing in memory, so it needs its database.
      final ready = await _databaseAnswers(config, services.client);
      return jsonResponse(
        <String, Object?>{
          'ok': ready,
          'status': ready ? 'ready' : 'degraded',
          'environment': config.nodeEnv,
          'checks': <String, Object?>{
            'database': ready ? 'ok' : 'unreachable',
            'dartEngine': 'ok',
            'diaryEncryption':
                config.diaryEncryptionKey.isEmpty ? 'missing' : 'configured',
            'geminiAi': config.geminiApiKey.isEmpty ? 'fallback' : 'configured',
          },
          'timestamp': isoMillis(services.now()),
        },
        status: ready ? 200 : 503,
      );
    });
}

Future<bool> _databaseAnswers(ServerConfig config, http.Client client) async {
  final key = config.supabaseServiceRoleKey.isNotEmpty
      ? config.supabaseServiceRoleKey
      : config.supabaseAnonKey;
  if (config.supabaseUrl.isEmpty || key.isEmpty) return false;
  try {
    final response = await client.get(
      Uri.parse('${config.supabaseUrl}/rest/v1/categories?select=id&limit=1'),
      headers: <String, String>{'apikey': key, 'authorization': 'Bearer $key'},
    ).timeout(const Duration(seconds: 4));
    return response.statusCode < 300;
  } on Exception {
    return false;
  }
}
