import 'dart:convert';

final RegExp _hexKey = RegExp(r'^[0-9a-fA-F]{64}$');
final RegExp _trailingSlashes = RegExp(r'/+$');

// Development and test only; production refuses to start without real keys.
const String _devDiaryKey =
    '1111111111111111111111111111111111111111111111111111111111111111';
const String _devHealthKey =
    '2222222222222222222222222222222222222222222222222222222222222222';

/// An OpenAI-compatible chat API.
class LlmProvider {
  const LlmProvider({
    required this.label,
    required this.baseUrl,
    required this.apiKey,
    required this.models,
  });

  final String label;
  final String baseUrl;
  final String apiKey;
  final List<String> models;

  bool get isConfigured =>
      baseUrl.isNotEmpty && apiKey.isNotEmpty && models.isNotEmpty;
}

/// The same environment variables as apps/api (docs/ENVIRONMENT.md), plus
/// `STATIC_DIR`.
class ServerConfig {
  const ServerConfig({
    this.nodeEnv = 'development',
    this.trustProxy = false,
    this.appUrl = 'http://localhost:3000',
    this.allowedOrigins = const <String>[],
    this.geminiApiKey = '',
    this.geminiPrimaryModel = 'gemini-3.6-flash',
    this.geminiSecondaryModel = 'gemini-3.5-flash-lite',
    this.groqLlm = const LlmProvider(
      label: 'groq',
      baseUrl: '',
      apiKey: '',
      models: <String>[],
    ),
    this.fallbackLlm = const LlmProvider(
      label: 'fallback',
      baseUrl: '',
      apiKey: '',
      models: <String>[],
    ),
    this.groqVisionModel = 'qwen/qwen3.8-27b',
    this.hardcoverApiToken = '',
    this.lastfmApiKey = '',
    this.spotifyClientId = '',
    this.intervalsApiKey = '',
    this.intervalsUserEmail = '',
    this.supabaseUrl = '',
    this.supabaseAnonKey = '',
    this.supabaseServiceRoleKey = '',
    this.diaryEncryptionKey = _devDiaryKey,
    this.healthTokenEncryptionKey = _devHealthKey,
    this.huaweiClientId = '',
    this.huaweiClientSecret = '',
    this.huaweiRedirectUri = '',
    this.googleCalendarClientId = '',
    this.googleCalendarClientSecret = '',
    this.googleCalendarRedirectUri = '',
    this.staticDir = '',
  });

  factory ServerConfig.fromEnvironment(Map<String, String> env) {
    String read(String name, [String fallback = '']) {
      final value = env[name]?.trim() ?? '';
      return value.isEmpty ? fallback : value;
    }

    List<String> split(String value) => value
        .split(',')
        .map((part) => part.trim())
        .where((part) => part.isNotEmpty)
        .toList();

    final nodeEnv = read('NODE_ENV', 'development');
    if (!const <String>{'development', 'test', 'production'}
        .contains(nodeEnv)) {
      throw const FormatException(
        'NODE_ENV must be development, test or production.',
      );
    }
    final isProd = nodeEnv == 'production';
    final supabaseUrl = read('SUPABASE_URL', read('VITE_SUPABASE_URL'))
        .replaceAll(_trailingSlashes, '');
    final serviceKey = read('SUPABASE_SERVICE_ROLE_KEY');
    final appUrl = read('APP_URL', 'http://localhost:3000');
    final baseUrl = appUrl.replaceAll(_trailingSlashes, '');
    final primaryModel = read('GEMINI_MODEL', 'gemini-3.6-flash');
    final huaweiId = read('HUAWEI_CLIENT_ID');
    final huaweiSecret = read('HUAWEI_CLIENT_SECRET');

    var diaryKey = normalizeKey(read('DIARY_ENCRYPTION_KEY'));
    if (diaryKey.isEmpty) {
      if (isProd) {
        throw const FormatException(
          'DIARY_ENCRYPTION_KEY must be a 64-character hex (or 32-byte base64) key in production.',
        );
      }
      diaryKey = _devDiaryKey;
    }
    if (isProd && (supabaseUrl.isEmpty || serviceKey.isEmpty)) {
      throw const FormatException(
        'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.',
      );
    }
    var healthKey = normalizeKey(read('HEALTH_TOKEN_ENCRYPTION_KEY'));
    if (healthKey.isEmpty) {
      if (isProd && huaweiId.isNotEmpty && huaweiSecret.isNotEmpty) {
        throw const FormatException(
          'HEALTH_TOKEN_ENCRYPTION_KEY is required when Huawei Health OAuth is enabled in production.',
        );
      }
      healthKey = isProd ? diaryKey : _devHealthKey;
    }

    final trustProxy = read('TRUST_PROXY').toLowerCase();
    return ServerConfig(
      nodeEnv: nodeEnv,
      trustProxy: trustProxy == 'true' ||
          trustProxy == '1' ||
          (trustProxy.isEmpty && read('RENDER').toLowerCase() == 'true'),
      appUrl: appUrl,
      allowedOrigins: split(
        read(
          'ALLOWED_ORIGINS',
          'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173',
        ),
      ),
      geminiApiKey: read('GEMINI_API_KEY'),
      geminiPrimaryModel: primaryModel,
      geminiSecondaryModel: primaryModel == 'gemini-3.6-flash'
          ? 'gemini-3.5-flash-lite'
          : 'gemini-3.6-flash',
      groqLlm: LlmProvider(
        label: 'groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: read('GROQ_API_KEY'),
        models: split(
          read('GROQ_MODELS', 'openai/gpt-oss-120b,llama-3.3-70b-versatile'),
        ),
      ),
      fallbackLlm: LlmProvider(
        label: 'fallback',
        baseUrl: read('FALLBACK_LLM_BASE_URL'),
        apiKey: read('FALLBACK_LLM_API_KEY'),
        models: split(read('FALLBACK_LLM_MODELS')),
      ),
      groqVisionModel: read('GROQ_VISION_MODEL', 'qwen/qwen3.8-27b'),
      hardcoverApiToken: read('HARDCOVER_API_TOKEN'),
      lastfmApiKey: read('LASTFM_API_KEY'),
      spotifyClientId: read('VITE_SPOTIFY_CLIENT_ID'),
      intervalsApiKey: read('INTERVALS_API_KEY'),
      intervalsUserEmail: read('INTERVALS_USER_EMAIL').toLowerCase(),
      supabaseUrl: supabaseUrl,
      supabaseAnonKey:
          read('SUPABASE_ANON_KEY', read('VITE_SUPABASE_ANON_KEY')),
      supabaseServiceRoleKey: serviceKey,
      diaryEncryptionKey: diaryKey,
      healthTokenEncryptionKey: healthKey,
      huaweiClientId: huaweiId,
      huaweiClientSecret: huaweiSecret,
      huaweiRedirectUri: read(
        'HUAWEI_REDIRECT_URI',
        '$baseUrl/api/v1/integrations/huawei/callback',
      ),
      googleCalendarClientId: read('GOOGLE_CALENDAR_CLIENT_ID'),
      googleCalendarClientSecret: read('GOOGLE_CALENDAR_CLIENT_SECRET'),
      googleCalendarRedirectUri: read(
        'GOOGLE_CALENDAR_REDIRECT_URI',
        '$baseUrl/api/v1/integrations/google-calendar/callback',
      ),
      staticDir: read('STATIC_DIR'),
    );
  }

  final String nodeEnv;
  final bool trustProxy;
  final String appUrl;
  final List<String> allowedOrigins;
  final String geminiApiKey;
  final String geminiPrimaryModel;
  final String geminiSecondaryModel;

  /// The main AI. Its account keeps no data.
  final LlmProvider groqLlm;
  final LlmProvider fallbackLlm;
  final String groqVisionModel;
  final String hardcoverApiToken;
  final String lastfmApiKey;

  /// Public: it only names the app to Spotify.
  final String spotifyClientId;
  final String intervalsApiKey;

  /// The one account that may read the Intervals.icu data.
  final String intervalsUserEmail;
  final String supabaseUrl;
  final String supabaseAnonKey;
  final String supabaseServiceRoleKey;
  final String diaryEncryptionKey;
  final String healthTokenEncryptionKey;
  final String huaweiClientId;
  final String huaweiClientSecret;
  final String huaweiRedirectUri;
  final String googleCalendarClientId;
  final String googleCalendarClientSecret;
  final String googleCalendarRedirectUri;
  final String staticDir;

  bool get isProd => nodeEnv == 'production';

  /// The key that only identifies the project; RLS still applies with it.
  String get publicKey =>
      supabaseAnonKey.isNotEmpty ? supabaseAnonKey : supabaseServiceRoleKey;

  bool get huaweiConfigured =>
      huaweiClientId.isNotEmpty && huaweiClientSecret.isNotEmpty;

  bool get googleCalendarConfigured =>
      googleCalendarClientId.isNotEmpty &&
      googleCalendarClientSecret.isNotEmpty;
}

/// A 64-character hex key, from hex or 32-byte base64; empty when it is neither.
String normalizeKey(String raw) {
  if (_hexKey.hasMatch(raw)) return raw;
  try {
    final bytes = base64.decode(base64.normalize(raw));
    if (bytes.length == 32) {
      return bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    }
  } on FormatException {
    // Not base64 either.
  }
  return '';
}
