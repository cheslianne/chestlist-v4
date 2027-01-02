import 'dart:io';

import 'package:chestlist_dart_engine/src/api.dart';
import 'package:chestlist_dart_engine/src/app.dart';
import 'package:chestlist_dart_engine/src/config.dart';
import 'package:chestlist_dart_engine/src/http/api.dart';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf_io.dart' as shelf_io;

/// Serves the public API (`/api/*`, and the web app when `STATIC_DIR` is set)
/// and, with `INTERNAL_ENGINE_SECRET`, the helper routes apps/api calls.
Future<void> main() async {
  final env = Platform.environment;
  final host = env['DART_ENGINE_HOST'] ?? '127.0.0.1';
  final port = int.tryParse(env['DART_ENGINE_PORT'] ?? '4001') ?? 4001;
  final internalSecret = env['INTERNAL_ENGINE_SECRET'] ?? '';
  final config = ServerConfig.fromEnvironment(env);

  if (internalSecret.isEmpty && config.supabaseUrl.isEmpty) {
    stderr.writeln(
      '[chestlist-dart-engine] Refusing to start: set SUPABASE_URL for the API, '
      'or INTERNAL_ENGINE_SECRET for the helper routes.',
    );
    exitCode = 1;
    return;
  }

  final client = http.Client();
  final server = await shelf_io.serve(
    serverHandler(
      api: createApiHandler(Services(config: config, client: client)),
      internal: internalSecret.isEmpty
          ? null
          : createDartEngineHandler(
              internalSecret: internalSecret,
              httpClient: client,
              hardcoverApiToken: env['HARDCOVER_API_TOKEN'],
            ),
    ),
    host,
    port,
  );
  server.autoCompress = true;
  stdout.writeln(
    '[chestlist-dart-engine] Listening on http://${server.address.address}:${server.port}',
  );

  Future<void> shutdown(ProcessSignal signal) async {
    stdout.writeln('[chestlist-dart-engine] Received $signal, closing...');
    await server.close(force: false);
    client.close();
    exit(0);
  }

  // Windows has no SIGTERM to listen for.
  if (!Platform.isWindows) ProcessSignal.sigterm.watch().listen(shutdown);
  ProcessSignal.sigint.watch().listen(shutdown);
}
