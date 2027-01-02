import 'dart:io';

import 'package:shelf/shelf.dart';

const Map<String, String> _types = <String, String>{
  'html': 'text/html; charset=utf-8',
  'js': 'application/javascript; charset=utf-8',
  'mjs': 'application/javascript; charset=utf-8',
  'css': 'text/css; charset=utf-8',
  'json': 'application/json; charset=utf-8',
  'webmanifest': 'application/manifest+json; charset=utf-8',
  'svg': 'image/svg+xml',
  'png': 'image/png',
  'jpg': 'image/jpeg',
  'jpeg': 'image/jpeg',
  'webp': 'image/webp',
  'ico': 'image/x-icon',
  'woff': 'font/woff',
  'woff2': 'font/woff2',
  'txt': 'text/plain; charset=utf-8',
  'xml': 'application/xml; charset=utf-8',
};

final RegExp _alwaysChecked =
    RegExp(r'(sw\.js|manifest\.webmanifest|index\.html)$');

/// Serves a built web app from [directory]. An address that is not a file gets
/// index.html, so the app's own pages open on reload.
Handler serveWebApp(String directory) {
  final root = Directory(directory).absolute.uri.normalizePath();
  return (request) async {
    if (request.method != 'GET' && request.method != 'HEAD') {
      return Response.notFound('Not Found');
    }
    final file = await _find(root, request.url.pathSegments) ??
        File.fromUri(root.resolve('index.html'));
    if (!await file.exists()) return Response.notFound('Not Found');
    final path = file.uri.path;
    return Response.ok(
      request.method == 'HEAD' ? null : file.openRead(),
      headers: <String, String>{
        'content-type': _types[path.split('.').last.toLowerCase()] ??
            'application/octet-stream',
        'content-length': '${await file.length()}',
        // Updates must reach phones, so these are checked every time.
        if (_alwaysChecked.hasMatch(path))
          'cache-control': 'no-cache'
        else if (path.contains('/assets/'))
          'cache-control': 'public, max-age=31536000, immutable',
      },
    );
  };
}

Future<File?> _find(Uri root, List<String> segments) async {
  final parts = segments.where((part) => part.isNotEmpty).toList();
  // Anything that could leave the folder is not a file of the app.
  if (parts.isEmpty ||
      parts.any((part) =>
          part.startsWith('..') || part.contains(RegExp(r'[/\\:\x00]')))) {
    return null;
  }
  for (final name in <String>[parts.last, '${parts.last}.html']) {
    final file = File.fromUri(
      root.resolveUri(
        Uri(pathSegments: <String>[...parts.take(parts.length - 1), name]),
      ),
    );
    if (await file.exists()) return file;
  }
  return null;
}
