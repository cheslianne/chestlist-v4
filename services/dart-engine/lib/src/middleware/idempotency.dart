import 'package:crypto/crypto.dart';
import 'package:shelf/shelf.dart';

/// Answers a repeated `Idempotency-Key` with the first result, so a retry or a
/// double tap is done once.
///
/// It remembers the last ten minutes of this server. Money changes are also
/// recorded with the key in the database, which covers restarts.
class IdempotencyCache {
  IdempotencyCache(this.now, {this.maxEntries = 1000});

  final DateTime Function() now;
  final int maxEntries;

  static const Duration _life = Duration(minutes: 10);

  final Map<String, ({DateTime at, Future<_Saved> result})> _entries =
      <String, ({DateTime at, Future<_Saved> result})>{};

  Future<Response> run({
    required String key,
    required String userId,
    required Request request,
    required List<int> body,
    required Future<Response> Function() action,
  }) async {
    final time = now();
    _entries.removeWhere((_, entry) => time.difference(entry.at) > _life);
    // A different body under the same key is a different request.
    final id =
        '$userId ${request.method} ${request.url.path} $key ${sha256.convert(body)}';
    final known = _entries[id];
    if (known != null) {
      final saved = await known.result;
      if (saved.isSuccess) return saved.toResponse(replayed: true);
      return action();
    }
    final result = action().then(_Saved.from);
    if (_entries.length >= maxEntries) _entries.remove(_entries.keys.first);
    _entries[id] = (at: time, result: result);
    try {
      final saved = await result;
      // A failed try must be free to run again.
      if (!saved.isSuccess) _entries.remove(id);
      return saved.toResponse();
    } catch (_) {
      _entries.remove(id);
      rethrow;
    }
  }
}

class _Saved {
  const _Saved(this.status, this.body, this.headers);

  static Future<_Saved> from(Response response) async => _Saved(
        response.statusCode,
        await response.readAsString(),
        <String, String>{...response.headers},
      );

  final int status;
  final String body;
  final Map<String, String> headers;

  bool get isSuccess => status >= 200 && status < 300;

  Response toResponse({bool replayed = false}) => Response(
        status,
        body: body,
        headers: <String, String>{
          ...headers,
          if (replayed) 'Idempotency-Replayed': 'true',
        },
      );
}
