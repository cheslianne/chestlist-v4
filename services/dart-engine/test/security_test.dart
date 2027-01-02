import 'dart:convert';

import 'package:chestlist_dart_engine/src/routes/reminders.dart';
import 'package:chestlist_dart_engine/src/security/crypto.dart';
import 'package:chestlist_dart_engine/src/security/pin.dart';
import 'package:chestlist_dart_engine/src/services/push_service.dart';
import 'package:pointycastle/export.dart' as pc;
import 'package:test/test.dart';

void main() {
  final key = 'ab' * 32;

  test('encrypted text opens with its key only, and not after a change', () {
    final sealed = encryptText('Mahal kita 💛', key);
    expect(isEncrypted(sealed), isTrue);
    expect(decryptText(sealed, key), 'Mahal kita 💛');
    expect(encryptText('Mahal kita 💛', key), isNot(sealed));
    expect(openText(sealed, 'cd' * 32), isNull);
    final last = sealed.substring(sealed.length - 1);
    final changed =
        '${sealed.substring(0, sealed.length - 1)}${last == '0' ? '1' : '0'}';
    expect(openText(changed, key), isNull);
  });

  test('reads what apps/api wrote', () {
    // Made with node:crypto the way apps/api does it.
    expect(
      decryptText(
          'aes256gcm:v1:070707070707070707070707:fd45b6350ab07aede7f68bd28417f449:fec5b115612695d5ba794570',
          key),
      'Salamat 💛',
    );
  });

  test('accepts a PIN hash that apps/api saved, and only that PIN', () async {
    // Made with node:crypto scrypt: PIN 1234 and a salt of zeros.
    const saved = 'scrypt:v1:00000000000000000000000000000000:'
        'f9f653f5c34720a7e255cd5c45915267d7bad5862b86d9a71cbe5eefeac08219';
    expect(await isPin('1234', saved), isTrue);
    expect(await isPin('1235', saved), isFalse);
    for (final broken in <String>['', 'scrypt:v1:', '$saved:00', 'x$saved']) {
      expect(await isPin('1234', broken), isFalse, reason: broken);
    }
    final ours = await hashPin('1234');
    expect(ours, matches(RegExp(r'^scrypt:v1:[0-9a-f]{32}:[0-9a-f]{64}$')));
    expect(ours, isNot(contains('1234:')));
    expect(await hashPin('1234'), isNot(ours));
  });

  test('every fifth wrong PIN locks the diary for longer', () {
    var tries = 0;
    var level = 0;
    final locks = <int>[];
    for (var i = 0; i < 25; i += 1) {
      final next = afterWrongPin(tries, level);
      (tries, level) = (next.failedAttempts, next.lockoutLevel);
      if (next.lockSeconds > 0) locks.add(next.lockSeconds);
    }
    expect(locks, <int>[60, 300, 900, 900, 900]);
  });

  test('a sign-in link works for its purpose, its key and ten minutes', () {
    final now = DateTime.utc(2026, 7, 15);
    final state = signOAuthState('user-1', 'huawei', key, now);
    String? read(String text,
            {String purpose = 'huawei', String? by, int after = 1}) =>
        verifyOAuthState(
            text, purpose, by ?? key, now.add(Duration(minutes: after)));
    expect(read(state), 'user-1');
    expect(read(state, purpose: 'google'), isNull);
    expect(read(state, by: 'cd' * 32), isNull);
    expect(read(state, after: 11), isNull);
    expect(read('${state}x'), isNull);
    expect(read('nonsense'), isNull);
  });

  test('a push message matches the example of RFC 8291', () {
    final sealed = encryptPush(
      message: utf8.encode('When I grow up, I want to be a watermelon'),
      p256dh:
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      salt: fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw'),
      senderSecret:
          fromBase64Url('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'),
    );
    expect(
      base64UrlBare(sealed),
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  test('a push is signed for the service it goes to', () {
    final keys = newPushKeys();
    expect(fromBase64Url(keys.publicKey).length, 65);
    final header = pushAuthorization(
      endpoint: Uri.parse('https://fcm.googleapis.com/fcm/send/abc'),
      subject: 'https://app.example.test',
      keys: keys,
      now: DateTime.utc(2026),
    );
    final token = RegExp(r'^vapid t=([^,]+), k=(.+)$').firstMatch(header)!;
    expect(token[2], keys.publicKey);
    final parts = token[1]!.split('.');
    expect(
      jsonDecode(utf8.decode(fromBase64Url(parts[1]))),
      containsPair('aud', 'https://fcm.googleapis.com'),
    );
    final signature = toHex(fromBase64Url(parts[2]));
    expect(signature.length, 128);
    final curve = pc.ECCurve_secp256r1();
    final check = pc.ECDSASigner(pc.SHA256Digest())
      ..init(
        false,
        pc.PublicKeyParameter<pc.ECPublicKey>(
          pc.ECPublicKey(
            curve.curve.decodePoint(fromBase64Url(keys.publicKey)),
            curve,
          ),
        ),
      );
    expect(
      check.verifySignature(
        utf8.encode('${parts[0]}.${parts[1]}'),
        pc.ECSignature(
          BigInt.parse(signature.substring(0, 64), radix: 16),
          BigInt.parse(signature.substring(64), radix: 16),
        ),
      ),
      isTrue,
    );
  });

  test('reminders go only to real notification services', () {
    expect(isPushServiceUrl('https://fcm.googleapis.com/fcm/send/a'), isTrue);
    expect(isPushServiceUrl('https://web.push.apple.com/a'), isTrue);
    for (final url in const <String>[
      'http://fcm.googleapis.com/a',
      'https://fcm.googleapis.com.evil.test/a',
      'https://evilgoogleapis.com/a',
      'https://user@fcm.googleapis.com/a',
      'https://fcm.googleapis.com:8443/a',
      'https://127.0.0.1/a',
      'nope',
    ]) {
      expect(isPushServiceUrl(url), isFalse, reason: url);
    }
  });
}
