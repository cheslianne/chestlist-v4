import 'dart:async';
import 'dart:io';

import 'package:chestlist_dart_engine/src/api.dart';
import 'package:chestlist_dart_engine/src/app.dart';
import 'package:chestlist_dart_engine/src/config.dart';
import 'package:chestlist_dart_engine/src/data/notes_store.dart';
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
  final services = Services(config: config, client: client);
  final server = await shelf_io.serve(
    serverHandler(
      api: createApiHandler(services),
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

  if (config.supabaseUrl.isNotEmpty &&
      config.supabaseServiceRoleKey.isNotEmpty) {
    unawaited(_encryptOlderDiary(services));
  }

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

/// Diary rows from before encryption covered every field. The next start tries
/// again when it cannot finish.
Future<void> _encryptOlderDiary(Services services) async {
  try {
    final count =
        await encryptOlderDiaryRows(services.serverDb, services.config);
    if (count > 0) {
      stdout.writeln('[Chestlist] Encrypted $count older diary row(s).');
    }
  } catch (_) {
    stderr.writeln(
      '[Chestlist] Older diary rows could not be encrypted yet; will retry next start.',
    );
  }
}
