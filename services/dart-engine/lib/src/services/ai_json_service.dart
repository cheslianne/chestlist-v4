import 'dart:convert';
import 'dart:typed_data';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import '../http/json.dart';

/// No AI that can do the job is set up.
class AiNotConfigured implements Exception {
  const AiNotConfigured();
}

/// Every AI that was asked failed.
class AiFailed implements Exception {
  const AiFailed();
}

/// A photo sent to an AI. It is read in memory and never stored.
typedef AiImage = ({Uint8List bytes, String mime});

/// Asks an AI for one JSON object.
class AiJsonService {
  const AiJsonService({required this.config, required this.client});

  final ServerConfig config;
  final http.Client client;

  bool get canRead => canReadWithGroq || config.geminiApiKey.isNotEmpty;
  bool get canReadWithGroq =>
      config.groqLlm.isConfigured && config.groqVisionModel.isNotEmpty;

  /// Reads a photo: Groq first (its account keeps no data, ADR-036), then
  /// Gemini, which with [secondLook] also tries when Groq could not read it.
  /// [clean] returns null when the answer is not usable.
  Future<T?> readPhoto<T extends Object>({
    required AiImage image,
    required String prompt,
    required String instruction,
    required String jsonKeys,
    required Json geminiSchema,
    required int maxTokens,
    required T? Function(Json answer) clean,
    bool secondLook = true,
    Duration groqTimeout = const Duration(seconds: 20),
    Duration geminiTimeout = const Duration(seconds: 15),
  }) async {
    var groqAnswered = false;
    if (canReadWithGroq) {
      final answer = await askProvider(
        LlmProvider(
          label: config.groqLlm.label,
          baseUrl: config.groqLlm.baseUrl,
          apiKey: config.groqLlm.apiKey,
          models: <String>[config.groqVisionModel],
        ),
        system: '$instruction\n$jsonKeys',
        user: prompt,
        image: image,
        temperature: 0.1,
        maxTokens: maxTokens,
        timeout: groqTimeout,
      );
      if (answer != null) {
        groqAnswered = true;
        final result = clean(answer);
        if (result != null || !secondLook) return result;
      }
    }
    if (config.geminiApiKey.isEmpty) {
      if (groqAnswered) return null;
      throw const AiNotConfigured();
    }
    return clean(
      await askGemini(
        prompt: prompt,
        instruction: instruction,
        schema: geminiSchema,
        image: image,
        timeout: geminiTimeout,
      ),
    );
  }

  /// Tries each model of an OpenAI-compatible provider within one time budget.
  /// Null when none gave a JSON object.
  Future<Json?> askProvider(
    LlmProvider provider, {
    required String system,
    required String user,
    AiImage? image,
    double temperature = 0.3,
    int maxTokens = 900,
    Duration timeout = const Duration(seconds: 8),
  }) async {
    if (!provider.isConfigured) return null;
    final clock = Stopwatch()..start();
    for (final model in provider.models) {
      final left = timeout - clock.elapsed;
      if (left < const Duration(milliseconds: 400)) break;
      // These models think first, and thinking counts toward the limit.
      final reasons = model.startsWith('openai/gpt-oss');
      try {
        final response = await client
            .post(
              Uri.parse(
                '${provider.baseUrl.replaceAll(RegExp(r'/+$'), '')}/chat/completions',
              ),
              headers: <String, String>{
                'content-type': 'application/json',
                'authorization': 'Bearer ${provider.apiKey}',
                'x-title': 'Chestlist',
              },
              body: jsonEncode(<String, Object?>{
                'model': model,
                'temperature': temperature,
                'max_tokens': maxTokens + (reasons ? 1500 : 0),
                if (reasons) 'reasoning_effort': 'low',
                if (model.startsWith('qwen/')) 'reasoning_format': 'hidden',
                'response_format': const <String, Object?>{
                  'type': 'json_object'
                },
                'messages': <Json>[
                  <String, Object?>{
                    'role': 'system',
                    'content': '$system\nReply with a single JSON object only.',
                  },
                  <String, Object?>{
                    'role': 'user',
                    'content': image == null
                        ? user
                        : <Json>[
                            <String, Object?>{'type': 'text', 'text': user},
                            <String, Object?>{
                              'type': 'image_url',
                              'image_url': <String, Object?>{
                                'url':
                                    'data:${image.mime};base64,${base64.encode(image.bytes)}',
                              },
                            },
                          ],
                  },
                ],
              }),
            )
            .timeout(left);
        if (response.statusCode != 200) continue;
        final reply = decodeJson(utf8.decode(response.bodyBytes));
        final choice = reply is Json ? reply.rows('choices').firstOrNull : null;
        final message = choice?['message'];
        final answer = message is Map
            ? extractJsonObject('${message['content'] ?? ''}')
            : null;
        if (answer != null) return answer;
      } on Exception {
        // The next model gets its turn.
      }
    }
    return null;
  }

  /// Asks Gemini's main model, then its second one. Throws [AiFailed] when
  /// neither gives an answer that [accept] takes.
  Future<Json> askGemini({
    required String prompt,
    required String instruction,
    required Json schema,
    AiImage? image,
    double? temperature,
    Duration timeout = const Duration(seconds: 15),
    bool Function(Json answer)? accept,
  }) async {
    for (final model in <String>{
      config.geminiPrimaryModel,
      config.geminiSecondaryModel,
    }) {
      try {
        final response = await client
            .post(
              Uri.parse(
                'https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent',
              ),
              headers: <String, String>{
                'content-type': 'application/json',
                'x-goog-api-key': config.geminiApiKey,
              },
              body: jsonEncode(<String, Object?>{
                'contents': <Json>[
                  <String, Object?>{
                    'role': 'user',
                    'parts': <Json>[
                      <String, Object?>{'text': prompt},
                      if (image != null)
                        <String, Object?>{
                          'inlineData': <String, Object?>{
                            'mimeType': image.mime,
                            'data': base64.encode(image.bytes),
                          },
                        },
                    ],
                  },
                ],
                'systemInstruction': <String, Object?>{
                  'parts': <Json>[
                    <String, Object?>{'text': instruction},
                  ],
                },
                'generationConfig': <String, Object?>{
                  if (temperature != null) 'temperature': temperature,
                  'responseMimeType': 'application/json',
                  'responseSchema': schema,
                  if (model.startsWith(RegExp('gemini-[34]')))
                    'thinkingConfig': const <String, Object?>{
                      'thinkingLevel': 'MINIMAL'
                    },
                },
              }),
            )
            .timeout(timeout);
        if (response.statusCode != 200) continue;
        final reply = decodeJson(utf8.decode(response.bodyBytes));
        final candidate =
            reply is Json ? reply.rows('candidates').firstOrNull : null;
        final content = candidate?['content'];
        final text = content is Json
            ? content
                .rows('parts')
                .where((part) => part['thought'] != true)
                .map((part) => part.text('text'))
                .join()
            : '';
        final answer = decodeJson(text.trim().isEmpty ? '{}' : text.trim());
        if (answer is Json && (accept?.call(answer) ?? true)) return answer;
      } on Exception {
        // The next model gets its turn.
      }
    }
    throw const AiFailed();
  }
}

/// The first JSON object in an answer, also inside a code fence or prose.
Json? extractJsonObject(String raw) {
  final text = raw.trim();
  final fenced = RegExp(r'```(?:json)?\s*([\s\S]*?)```', caseSensitive: false)
      .firstMatch(text)
      ?.group(1);
  final first = text.indexOf('{');
  final last = text.lastIndexOf('}');
  for (final candidate in <String>[
    text,
    if (fenced != null) fenced.trim(),
    if (first >= 0 && last > first) text.substring(first, last + 1),
  ]) {
    try {
      final value = decodeJson(candidate);
      if (value is Json) return value;
    } on FormatException {
      // Not this one.
    }
  }
  return null;
}

/// The type of a photo from its first bytes, whatever its name says.
String? detectImageMime(Uint8List bytes) {
  bool has(int at, List<int> signature) =>
      bytes.length >= 12 &&
      signature.indexed.every((entry) => bytes[at + entry.$1] == entry.$2);
  if (has(0, const <int>[0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (has(0, const <int>[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }
  // RIFF....WEBP
  return has(0, const <int>[0x52, 0x49, 0x46, 0x46]) &&
          has(8, const <int>[0x57, 0x45, 0x42, 0x50])
      ? 'image/webp'
      : null;
}

/// The bytes of a base64 photo, with or without its `data:` start. Empty when
/// it is not base64.
Uint8List decodePhoto(String raw) {
  final text = raw.trim();
  final comma = text.indexOf(',');
  final data =
      text.startsWith('data:') && comma > 0 ? text.substring(comma + 1) : text;
  try {
    return base64.decode(base64.normalize(data.replaceAll(RegExp(r'\s'), '')));
  } on FormatException {
    return Uint8List(0);
  }
}
