import 'dart:convert';
import 'dart:isolate';
import 'dart:typed_data';

import 'package:pointycastle/export.dart' as pc;

import '../middleware/internal_auth.dart';
import 'crypto.dart';

const String _prefix = 'scrypt:v1:';
const int _saltBytes = 16;
const int _hashBytes = 32;

const int _maxTries = 5;
const List<int> _lockSeconds = <int>[60, 300, 900];

final RegExp diaryPin = RegExp(r'^\d{4}$');

/// scrypt with the settings Node uses by default, which made the stored hashes.
/// It is slow on purpose, so it runs beside the server, not in it.
Future<Uint8List> _scrypt(String pin, Uint8List salt) => Isolate.run(
      () => (pc.Scrypt()
            ..init(pc.ScryptParameters(16384, 8, 1, _hashBytes, salt)))
          .process(Uint8List.fromList(utf8.encode(pin))),
    );

/// `scrypt:v1:<salt>:<hash>`, the format apps/api reads and writes.
Future<String> hashPin(String pin) async {
  final salt = randomBytes(_saltBytes);
  return '$_prefix${toHex(salt)}:${toHex(await _scrypt(pin, salt))}';
}

Future<bool> isPin(String pin, String saved) async {
  if (!diaryPin.hasMatch(pin) || !saved.startsWith(_prefix)) return false;
  final parts = saved.substring(_prefix.length).split(':');
  if (parts.length != 2 ||
      parts[0].length != _saltBytes * 2 ||
      parts[1].length != _hashBytes * 2) {
    return false;
  }
  final Uint8List salt;
  try {
    salt = fromHex(parts[0]);
  } on FormatException {
    return false;
  }
  return constantTimeEquals(
    toHex(await _scrypt(pin, salt)),
    parts[1].toLowerCase(),
  );
}

/// What a wrong PIN leads to: every fifth one locks the diary for 1, then 5,
/// then 15 minutes.
({int failedAttempts, int lockoutLevel, int lockSeconds}) afterWrongPin(
  int failedAttempts,
  int lockoutLevel,
) {
  final tries = failedAttempts + 1;
  if (tries < _maxTries) {
    return (failedAttempts: tries, lockoutLevel: lockoutLevel, lockSeconds: 0);
  }
  final level =
      lockoutLevel < _lockSeconds.length ? lockoutLevel + 1 : lockoutLevel;
  return (
    failedAttempts: 0,
    lockoutLevel: level,
    lockSeconds: _lockSeconds[level - 1],
  );
}
