import 'package:chestlist_dart/chestlist_dart.dart';

import 'ai_json_service.dart';

const String _instruction =
    "You classify one personal expense for a Filipino student. Choose the best PRIMARY category, then the best SUBCATEGORY under it, using ONLY the provided list. The text may be English, Tagalog, Taglish or a Filipino dish, brand, place or app name, so use your general knowledge of Philippine food, brands, transport and culture to infer the type of expense even if you have never seen the exact words. Philippine ride-hailing, motorcycle taxi, and courier/delivery apps such as Angkas, JoyRide, Move It, Grab, InDrive (or \"in drive\"), and Lalamove are all under the 'transport' category whenever 'transport' is in the provided list (choose 'motor_taxi' for Angkas/JoyRide/Move It, 'grab_taxi' for Grab/InDrive/in drive, or null if no transport subcategory fits). Use the amount as a hint if given (for example a small amount is more likely a meal or fare). If a name could mean more than one thing (for example 'Bicol Express' could be a dish or a train), choose the most likely one and lower the confidence. If no subcategory fits, return null. If you cannot tell, return 'others' with low confidence. Reply with JSON only. Never invent a category or subcategory key.";

Json _answer(
  Object? category,
  num confidence,
  Object? subcategory,
  num subcategoryConfidence, [
  String? source,
]) =>
    <String, Object?>{
      'category': category,
      'category_confidence': confidence,
      'subcategory': subcategory,
      'subcategory_confidence': subcategoryConfidence,
      'new_subcategory_suggestion': null,
      if (source != null) 'source': source,
    };

/// Picks a category for an expense: Gemini, then the backup provider, then
/// keyword rules. An expense is not diary content, so the backup may see it.
class ExpenseCategorizer {
  const ExpenseCategorizer(this._ai);

  final AiJsonService _ai;

  /// Throws [AiFailed] or [AiNotConfigured] when nothing could answer.
  Future<Json> categorize(Json expense) async {
    final patient = expense.flag('isRetry');
    final prompt = _prompt(expense);
    AiFailed? problem;
    final hasGemini = _ai.config.geminiApiKey.isNotEmpty;
    if (hasGemini) {
      try {
        final answer = await _ai.tryGemini(
          prompt: prompt,
          instruction: _instruction,
          schema: _schema(expense),
          temperature: 0.1,
          careful: true,
          within: Duration(milliseconds: patient ? 11600 : 7800),
          hedgeAfter: const Duration(milliseconds: 1900),
        );
        final result = _check(expense, answer, 'gemini');
        if (result != null) return result;
      } on AiFailed catch (error) {
        problem = error;
      }
    }

    final keys = expense.rows('categories').map((c) => c['key']).join(', ');
    final backup = await _ai.askProvider(
      _ai.config.fallbackLlm,
      system: '$_instruction\nReturn JSON with keys: category (one of: $keys), '
          'category_confidence (0-1), subcategory (a subcategory key or null), '
          'subcategory_confidence (0-1).',
      user: prompt,
      temperature: 0.1,
      maxTokens: 200,
      timeout: Duration(seconds: patient ? 9 : 6),
    );
    final result = _check(expense, backup, 'fallback_ai');
    if (result != null) return result;

    final guess = classifyExpenseLocally(
      description: expense.text('description'),
      merchant: expense.textOrNull('merchant'),
      useSubcategories: expense.flag('useSubcategories'),
      categories: expense.rows('categories'),
    );
    if (guess != null) {
      return _answer(
        guess['categoryKey'],
        guess.numOrNull('categoryConfidence')!,
        guess['subcategoryKey'],
        guess.numOrNull('subcategoryConfidence')!,
        'smart_local',
      );
    }
    if (!hasGemini) throw const AiNotConfigured();
    if (problem != null) throw problem;
    return _answer(null, 0, null, 0);
  }

  static String _prompt(Json expense) {
    final withParts = expense.flag('useSubcategories');
    final categories = expense.rows('categories');
    final keys = categories.map((c) => c['key']).toSet();
    // Examples of categories that are gone would only confuse it.
    final examples = expense
        .rows('examples')
        .where((e) => keys.contains(e['categoryKey']))
        .toList();
    final merchant = expense.filled('merchant');
    final amount = expense.numOrNull('amountCentavos') ?? 0;
    String parts(Json category) => withParts &&
            category.rows('subcategories').isNotEmpty
        ? ': [${category.rows('subcategories').map((s) => '${s['key']} (${s['label']})').join(', ')}]'
        : '';
    return <String>[
      'Expense description: "${expense['description']}"',
      if (merchant != null) 'Merchant: "$merchant"',
      if (amount > 0) 'Amount: PHP ${(amount / 100).toStringAsFixed(2)}',
      'Subcategories enabled: ${withParts ? 'yes' : 'no'}',
      'Available categories and subcategories:',
      for (final c in categories) '- ${c['key']} (${c['label']})${parts(c)}',
      if (examples.isNotEmpty) ...<String>[
        "This user's own past categorizations (follow their personal conventions when the new expense is similar, they override general knowledge):",
        for (final e in examples)
          '- "${e['description']}" -> ${e['categoryKey']}'
              '${withParts && e.filled('subcategoryKey') != null ? ' / ${e['subcategoryKey']}' : ''}',
      ],
    ].join('\n');
  }

  static Json _schema(Json expense) => <String, Object?>{
        'type': 'OBJECT',
        'properties': <String, Object?>{
          'category': <String, Object?>{
            'type': 'STRING',
            'enum': <Object?>[
              for (final c in expense.rows('categories')) c['key'],
            ],
          },
          'category_confidence': const <String, Object?>{'type': 'NUMBER'},
          'subcategory': const <String, Object?>{
            'type': 'STRING',
            'nullable': true,
          },
          'subcategory_confidence': const <String, Object?>{'type': 'NUMBER'},
        },
        'required': const <String>[
          'category',
          'category_confidence',
          'subcategory',
          'subcategory_confidence',
        ],
      };

  /// Only takes an answer that names one of the person's own categories.
  static Json? _check(Json expense, Json? answer, String source) {
    Json? find(List<Json> options, Object? said) {
      if (said is! String) return null;
      final name = said.trim().toLowerCase();
      bool has(Json option, String key) =>
          option.text(key).toLowerCase() == name;
      return options.where((o) => has(o, 'key')).firstOrNull ??
          options.where((o) => has(o, 'label')).firstOrNull;
    }

    num sure(String key) {
      final value = jsNumber(answer?[key]);
      return value.isFinite ? value.clamp(0, 1) : 0;
    }

    final category = find(expense.rows('categories'), answer?['category']);
    if (category == null) return null;
    final part = expense.flag('useSubcategories')
        ? find(category.rows('subcategories'), answer?['subcategory'])
        : null;
    return _answer(
      category['key'],
      sure('category_confidence'),
      part?['key'],
      part == null ? 0 : sure('subcategory_confidence'),
      source,
    );
  }
}
