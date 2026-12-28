import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:shelf/shelf_io.dart' as shelf_io;

import 'package:chestlist_dart_engine/src/app.dart';

Future<void> main() async {
  final env = Platform.environment;
  final host = env['DART_ENGINE_HOST'] ?? '127.0.0.1';
  final port = int.tryParse(env['DART_ENGINE_PORT'] ?? '4001') ?? 4001;
  final internalSecret = env['INTERNAL_ENGINE_SECRET'] ?? '';
  final hardcoverToken = env['HARDCOVER_API_TOKEN'];

  if (internalSecret.isEmpty) {
    stderr.writeln(
      '[chestlist-dart-engine] Refusing to start without INTERNAL_ENGINE_SECRET.',
    );
    exitCode = 1;
    return;
  }

  final client = http.Client();
  final handler = createDartEngineHandler(
    internalSecret: internalSecret,
    httpClient: client,
    hardcoverApiToken: hardcoverToken,
  );

  final server = await shelf_io.serve(handler, host, port);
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

  ProcessSignal.sigterm.watch().listen(shutdown);
  ProcessSignal.sigint.watch().listen(shutdown);
}
