import { classifyExpenseLocally } from '@chestlist/domain/categorizer';
import {
  matchLearnedRule,
  predictFromHistory,
  selectFewShotExamples,
} from '@chestlist/domain/categoryLearning';
import { rawApi } from './client.js';

/** What the person is told before a description leaves the device. */
export const CATEGORY_PRIVACY =
  'Your expense description is sent to our AI service only to suggest a category.';

const SURE = 0.6;
const TIMEOUT_MS = 8000;
const HISTORY = 600;

export const normalizeText = (text) => text.trim().toLowerCase().replace(/\s+/g, ' ');

const cache = new Map();
export const forgetSuggestions = () => cache.clear();

/**
 * Suggests a category for what was typed: a remembered choice first, then past expenses, then the
 * server, then a keyword list on this device. Returns { category, subcategory, confidence } or null.
 */
export async function suggestCategory({
  description,
  amountCentavos,
  categories,
  expenses,
  rules,
  useSubcategories,
  signal,
}) {
  const active = categories.filter((c) => !c.isArchived);
  const pick = (categoryId, subcategoryId, confidence) => {
    const category = active.find((c) => c.id === categoryId);
    if (!category) return null;
    const subcategory =
      (useSubcategories &&
        category.subcategories.find((s) => !s.isArchived && s.id === subcategoryId)) ||
      null;
    return { category, subcategory, confidence };
  };
  const pickByKey = (categoryKey, subcategoryKey, confidence) => {
    const category = active.find((c) => c.key === categoryKey?.trim().toLowerCase());
    const sub = category?.subcategories.find((s) => s.key === subcategoryKey?.trim().toLowerCase());
    return category ? pick(category.id, sub?.id, confidence) : null;
  };

  const input = { description, merchant: null };
  const history = expenses.slice(0, HISTORY).map((e) => ({
    title: e.title,
    merchant: e.merchant,
    categoryId: e.categoryId,
    subcategoryId: e.subcategoryId,
    confirmed: e.categoryUserConfirmed,
    createdAt: e.createdAt,
  }));
  const known = matchLearnedRule(input, rules) ?? predictFromHistory(input, history);
  const remembered = known && pick(known.categoryId, known.subcategoryId, known.confidence);
  if (remembered) return remembered;

  const text = normalizeText(description);
  const cached = cache.get(text);
  if (cached) return pick(cached.categoryId, cached.subcategoryId, cached.confidence);

  const choices = active.map((c) => ({
    key: c.key,
    label: c.label,
    subcategories: useSubcategories
      ? c.subcategories.filter((s) => !s.isArchived).map((s) => ({ key: s.key, label: s.label }))
      : [],
  }));

  let found = null;
  try {
    const answer = await rawApi('/categorize-expense', {
      method: 'POST',
      signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]),
      body: {
        description: description.trim(),
        merchant: null,
        amountCentavos: amountCentavos || null,
        useSubcategories,
        isRetry: false,
        examples: selectFewShotExamples(input, history, (categoryId, subcategoryId) => {
          const past = pick(categoryId, subcategoryId, 1);
          return past
            ? { categoryKey: past.category.key, subcategoryKey: past.subcategory?.key ?? null }
            : null;
        }),
        categories: choices,
      },
    });
    if (answer.category_confidence >= SURE) {
      const isSubSure = answer.subcategory_confidence >= SURE;
      found = pickByKey(
        answer.category,
        isSubSure ? answer.subcategory : null,
        answer.category_confidence
      );
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    const local = classifyExpenseLocally({
      description: description.trim(),
      merchant: null,
      useSubcategories,
      categories: choices,
    });
    if (local) found = pickByKey(local.categoryKey, local.subcategoryKey, local.categoryConfidence);
  }
  if (found) {
    cache.set(text, {
      categoryId: found.category.id,
      subcategoryId: found.subcategory?.id,
      confidence: found.confidence,
    });
  }
  return found;
}
