import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:crypto/crypto.dart';
import 'package:cryptography/cryptography.dart'
    show Mac, SecretBox, SecretBoxAuthenticationError, SecretKeyData;
import 'package:cryptography/dart.dart' show DartAesGcm;

import '../middleware/internal_auth.dart';

const String _prefix = 'aes256gcm:v1:';
const int _ivBytes = 12;
const int _tagBytes = 16;

final Random _random = Random.secure();

Uint8List randomBytes(int length) => Uint8List.fromList(
      List<int>.generate(length, (_) => _random.nextInt(256)),
    );

String toHex(List<int> bytes) =>
    bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();

Uint8List fromHex(String hex) {
  if (hex.length.isOdd) throw const FormatException('Invalid hex.');
  return Uint8List.fromList(<int>[
    for (var i = 0; i < hex.length; i += 2)
      int.parse(hex.substring(i, i + 2), radix: 16),
  ]);
}

/// A random version 4 UUID.
String newUuid() {
  final bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = toHex(bytes);
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-'
      '${hex.substring(16, 20)}-${hex.substring(20)}';
}

String sha256Hex(String text) => sha256.convert(utf8.encode(text)).toString();

/// AES-GCM with the tag after the data. Throws [FormatException] when opening
/// data that was changed or sealed with another key.
Uint8List aesGcm({
  required bool encrypt,
  required Uint8List key,
  required Uint8List iv,
  required Uint8List data,
}) {
  final cipher =
      key.length == 16 ? DartAesGcm.with128bits() : DartAesGcm.with256bits();
  final secretKeyData = SecretKeyData(key);
  if (encrypt) {
    final box =
        cipher.encryptSync(data, secretKeyData: secretKeyData, nonce: iv);
    return Uint8List.fromList(<int>[...box.cipherText, ...box.mac.bytes]);
  }
  final split = data.length - _tagBytes;
  try {
    return Uint8List.fromList(
      cipher.decryptSync(
        SecretBox(
          data.sublist(0, split),
          nonce: iv,
          mac: Mac(data.sublist(split)),
        ),
        secretKeyData: secretKeyData,
      ),
    );
  } on SecretBoxAuthenticationError {
    throw const FormatException('Encrypted payload could not be read.');
  }
}

bool isEncrypted(Object? value) => value is String && value.startsWith(_prefix);

/// `aes256gcm:v1:<iv>:<tag>:<data>`, the format apps/api reads and writes.
String encryptText(String text, String keyHex) {
  final iv = randomBytes(_ivBytes);
  final sealed = aesGcm(
    encrypt: true,
    key: fromHex(keyHex),
    iv: iv,
    data: utf8.encode(text),
  );
  final split = sealed.length - _tagBytes;
  return '$_prefix${toHex(iv)}:${toHex(sealed.sublist(split))}:${toHex(sealed.sublist(0, split))}';
}

/// Throws when the text was changed or the key is wrong.
String decryptText(String payload, String keyHex) {
  final parts = isEncrypted(payload)
      ? payload.substring(_prefix.length).split(':')
      : const <String>[];
  if (parts.length != 3 ||
      parts[0].length != _ivBytes * 2 ||
      parts[1].length != _tagBytes * 2) {
    throw const FormatException('Malformed encrypted payload.');
  }
  return utf8.decode(
    aesGcm(
      encrypt: false,
      key: fromHex(keyHex),
      iv: fromHex(parts[0]),
      data: fromHex('${parts[2]}${parts[1]}'),
    ),
  );
}

String base64UrlBare(List<int> bytes) =>
    base64Url.encode(bytes).replaceAll('=', '');

Uint8List fromBase64Url(String text) =>
    base64Url.decode(base64Url.normalize(text));

const Duration _stateLife = Duration(minutes: 10);

String _sign(String payload, String secret) => base64UrlBare(
      Hmac(sha256, utf8.encode(secret)).convert(utf8.encode(payload)).bytes,
    );

/// Ties a provider's callback to the signed-in account for ten minutes.
/// [purpose] stops a state for one provider being used with another.
String signOAuthState(
  String userId,
  String purpose,
  String secret,
  DateTime now,
) {
  final payload = base64UrlBare(
    utf8.encode(
      jsonEncode(<String, Object?>{
        'uid': userId,
        'p': purpose,
        'exp': now.add(_stateLife).millisecondsSinceEpoch,
        'nonce': toHex(randomBytes(8)),
      }),
    ),
  );
  return '$payload.${_sign(payload, secret)}';
}

/// The account, or null when the state is forged, old or for something else.
String? verifyOAuthState(
  String state,
  String purpose,
  String secret,
  DateTime now,
) {
  final parts = state.split('.');
  if (parts.length != 2 ||
      !constantTimeEquals(parts[1], _sign(parts[0], secret))) {
    return null;
  }
  try {
    final payload = jsonDecode(utf8.decode(fromBase64Url(parts[0])));
    if (payload is! Json || payload['p'] != purpose) return null;
    final userId = payload['uid'];
    final expires = payload['exp'];
    return userId is String &&
            userId.isNotEmpty &&
            expires is num &&
            now.millisecondsSinceEpoch <= expires
        ? userId
        : null;
  } on FormatException {
    return null;
  }
}

/// Saved text in the clear: plain text as it is, and null when it is missing or
/// cannot be read.
String? openText(String? saved, String keyHex) {
  if (saved == null || !isEncrypted(saved)) return saved;
  try {
    return decryptText(saved, keyHex);
  } on FormatException {
    return null;
  }
}
