import 'dart:convert';
import 'dart:typed_data';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:pointycastle/export.dart' as pc;

import '../config.dart';
import '../data/supabase.dart';
import '../http/json.dart';
import '../security/crypto.dart';

enum PushResult {
  sent,

  /// The browser dropped this subscription.
  gone,
  failed,
}

/// The server's own key pair, in the form browsers and `web-push` use.
typedef PushKeys = ({String publicKey, String privateKey});

final pc.ECDomainParameters _curve = pc.ECCurve_secp256r1();

Uint8List _bytesOf(BigInt value, [int length = 32]) =>
    fromHex(value.toRadixString(16).padLeft(length * 2, '0'));

BigInt _numberOf(List<int> bytes) => BigInt.parse(toHex(bytes), radix: 16);

Uint8List _publicOf(BigInt secret) => (_curve.G * secret)!.getEncoded(false);

Uint8List _newSecret() {
  while (true) {
    final bytes = randomBytes(32);
    final secret = _numberOf(bytes);
    if (secret > BigInt.zero && secret < _curve.n) return bytes;
  }
}

PushKeys newPushKeys() {
  final secret = _newSecret();
  return (
    publicKey: base64UrlBare(_publicOf(_numberOf(secret))),
    privateKey: base64UrlBare(secret),
  );
}

List<int> _hmac(List<int> key, List<int> data) =>
    Hmac(sha256, key).convert(data).bytes;

/// Encrypts a message so only the browser can read it (RFC 8291).
/// [salt] and [senderSecret] are fresh each time; tests pass known ones.
Uint8List encryptPush({
  required List<int> message,
  required String p256dh,
  required String auth,
  Uint8List? salt,
  Uint8List? senderSecret,
}) {
  final browserKey = fromBase64Url(p256dh);
  final point = _curve.curve.decodePoint(browserKey);
  if (point == null || point.isInfinity) {
    throw const FormatException('Bad push key.');
  }
  final secret = _numberOf(senderSecret ?? _newSecret());
  final senderKey = _publicOf(secret);
  final shared = _bytesOf((point * secret)!.x!.toBigInteger()!);
  final usedSalt = salt ?? randomBytes(16);

  final ikm = _hmac(_hmac(fromBase64Url(auth), shared), <int>[
    ...utf8.encode('WebPush: info'),
    0,
    ...browserKey,
    ...senderKey,
    1,
  ]);
  final prk = _hmac(usedSalt, ikm);
  Uint8List derive(String label, int length) => Uint8List.fromList(
        _hmac(prk, <int>[...utf8.encode('Content-Encoding: $label'), 0, 1])
            .sublist(0, length),
      );
  final sealed = aesGcm(
    encrypt: true,
    key: derive('aes128gcm', 16),
    iv: derive('nonce', 12),
    // 2 marks the last (and only) record.
    data: Uint8List.fromList(<int>[...message, 2]),
  );
  return Uint8List.fromList(<int>[
    ...usedSalt,
    0, 0, 16, 0, // record size 4096
    senderKey.length,
    ...senderKey,
    ...sealed,
  ]);
}

/// Proves to the notification service who is sending (RFC 8292).
String pushAuthorization({
  required Uri endpoint,
  required String subject,
  required PushKeys keys,
  required DateTime now,
}) {
  String part(Json json) => base64UrlBare(utf8.encode(encodeJson(json)));
  final expires =
      now.add(const Duration(hours: 12)).millisecondsSinceEpoch ~/ 1000;
  final unsigned =
      '${part(const <String, Object?>{'typ': 'JWT', 'alg': 'ES256'})}.'
      '${part(<String, Object?>{
        'aud': endpoint.origin,
        'exp': expires,
        'sub': subject
      })}';
  final signer =
      pc.ECDSASigner(pc.SHA256Digest(), pc.HMac(pc.SHA256Digest(), 64))
        ..init(
          true,
          pc.PrivateKeyParameter<pc.ECPrivateKey>(
            pc.ECPrivateKey(_numberOf(fromBase64Url(keys.privateKey)), _curve),
          ),
        );
  final signature =
      signer.generateSignature(utf8.encode(unsigned)) as pc.ECSignature;
  final signed = base64UrlBare(
    <int>[..._bytesOf(signature.r), ..._bytesOf(signature.s)],
  );
  return 'vapid t=$unsigned.$signed, k=${keys.publicKey}';
}

/// Sends notifications to browsers (ADR-039). The keys are made on first use
/// and kept encrypted in `app_secrets`.
class PushService {
  PushService({
    required this.config,
    required this.client,
    required this.serverDb,
    required this.now,
  });

  final ServerConfig config;
  final http.Client client;
  final Db serverDb;
  final DateTime Function() now;

  Future<PushKeys>? _keys;

  Future<String> publicKey() async => (await _loadKeys()).publicKey;

  Future<PushKeys> _loadKeys() async {
    try {
      return await (_keys ??= _readOrCreateKeys());
    } catch (_) {
      _keys = null;
      rethrow;
    }
  }

  Future<PushKeys> _readOrCreateKeys() async {
    const Where name = <String, Object>{'name': 'vapid_keys'};
    Future<String?> saved() async =>
        (await serverDb.find('app_secrets', name, columns: 'value'))
            ?.filled('value');
    var value = await saved();
    if (value == null) {
      final fresh = newPushKeys();
      await serverDb.upsertAll(
        'app_secrets',
        <Json>[
          <String, Object?>{
            'name': 'vapid_keys',
            'value': encryptText(
              encodeJson(<String, Object?>{
                'publicKey': fresh.publicKey,
                'privateKey': fresh.privateKey,
              }),
              config.diaryEncryptionKey,
            ),
          },
        ],
        onConflict: 'name',
        keepExisting: true,
      );
      // Another server may have saved its keys first.
      value = await saved();
    }
    final keys =
        decodeJson(decryptText(value ?? '', config.diaryEncryptionKey));
    if (keys is! Json) {
      throw const FormatException('Push keys could not be read.');
    }
    return (
      publicKey: keys.text('publicKey'),
      privateKey: keys.text('privateKey')
    );
  }

  /// [subscription] is what the browser's `PushSubscription.toJSON()` gave.
  Future<PushResult> send(Json subscription, Json message) async {
    final keys = await _loadKeys();
    try {
      final endpoint = Uri.parse(subscription.text('endpoint'));
      final browser = subscription['keys']! as Json;
      final response = await client
          .post(
            endpoint,
            headers: <String, String>{
              'authorization': pushAuthorization(
                endpoint: endpoint,
                subject: config.appUrl.startsWith('https://')
                    ? config.appUrl
                    : 'https://chestlist.onrender.com',
                keys: keys,
                now: now(),
              ),
              'content-encoding': 'aes128gcm',
              'content-type': 'application/octet-stream',
              // A reminder older than an hour is no longer useful.
              'ttl': '3600',
              'urgency': 'normal',
            },
            body: encryptPush(
              message: utf8.encode(encodeJson(message)),
              p256dh: browser.text('p256dh'),
              auth: browser.text('auth'),
            ),
          )
          .timeout(const Duration(seconds: 15));
      return switch (response.statusCode) {
        >= 200 && < 300 => PushResult.sent,
        404 || 410 => PushResult.gone,
        _ => PushResult.failed,
      };
    } catch (_) {
      // Keys a browser never makes fail with errors as well as exceptions.
      return PushResult.failed;
    }
  }
}
