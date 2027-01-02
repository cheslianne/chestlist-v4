import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:shelf/shelf.dart';
import 'package:shelf/shelf_io.dart' as shelf_io;

import 'fake_supabase.dart';

/// Serves the fake for tool/record_route_parity.mjs, which starts and stops it.
Future<void> main(List<String> args) async {
  final fake = FakeSupabase(args.first);
  final server = await shelf_io.serve(
    (request) async {
      if (request.url.path != '__reset') return fake.handle(request);
      final ask = jsonDecode(await request.readAsString()) as Json;
      resetFake(fake, ask);
      return Response.ok('{}');
    },
    '127.0.0.1',
    0,
  );
  stdout.writeln('PORT ${server.port}');
  // Stops with the recorder that started it.
  await stdin.drain<void>();
  await server.close(force: true);
}
