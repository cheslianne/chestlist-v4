import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config.dart';

/// The signed-in person, as Supabase Auth reports them.
typedef AuthUser = ({String id, String email});

/// Checks a bearer token. Null means it is not accepted.
typedef TokenVerifier = Future<AuthUser?> Function(String token);

/// Asks Supabase Auth about the token, so signing out or removing an account
/// takes effect at once. A `user_id` sent by the client is never used.
TokenVerifier supabaseTokenVerifier(ServerConfig config, http.Client client) =>
    (token) async {
      if (config.supabaseUrl.isEmpty || config.publicKey.isEmpty) return null;
      final response = await client.get(
        Uri.parse('${config.supabaseUrl}/auth/v1/user'),
        headers: <String, String>{
          'apikey': config.publicKey,
          'authorization': 'Bearer $token',
        },
      ).timeout(const Duration(seconds: 10));
      if (response.statusCode != 200) return null;
      final user = jsonDecode(utf8.decode(response.bodyBytes));
      if (user is! Map || user['id'] is! String || user['id'] == '') {
        return null;
      }
      return (id: user['id'] as String, email: '${user['email'] ?? ''}');
    };
