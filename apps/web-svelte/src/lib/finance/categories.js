import { CATEGORY_SEEDS } from './category-seeds.js';

/** Categories are saved with an emoji, so old data keeps working. This draws it as clay (ADR-076). */
const CLAY_BY_EMOJI = {
  '🍽': ['bowl'],
  '🛒': ['cart', 'leaf'],
  '☕': ['cup'],
  '🎉': ['party'],
  '🐾': ['paw'],
  '🚌': ['bus'],
  '🎬': ['film', 'secondary'],
  '🏠': ['home'],
  '👕': ['shirt', 'secondary'],
  '✨': ['lipstick'],
  '💊': ['pill'],
  '📚': ['book'],
  '💡': ['bulb'],
  '🎁': ['gift'],
  '📦': ['box'],
  '🛍': ['bag'],
  '🎮': ['gamepad'],
  '🏋': ['dumbbell'],
  '✈': ['plane'],
  '🎵': ['music'],
  '🧾': ['receipt'],
  '🏷': ['tag'],
};

/** The icons offered for a person's own categories. */
export const ICON_CHOICES = Object.keys(CLAY_BY_EMOJI).filter((emoji) => emoji !== '🛒');

/** The clay icon for a saved emoji. An emoji without one gets the tag. */
export function clayIcon(emoji) {
  const [icon, tone] = CLAY_BY_EMOJI[String(emoji ?? '').replace(/\uFE0F/g, '')] ?? ['tag'];
  return { icon, tone };
}

/** Theme-aware enamel for the built-in categories; a person's own color for the rest. */
const ENAMEL = {
  food: 'food',
  transport: 'transport',
  education: 'school',
  bills: 'bills',
  beauty: 'care',
  health: 'health',
  social_life: 'fun',
  culture: 'fun',
  others: 'other',
};

export const categoryColor = (category) =>
  category.userId === null && ENAMEL[category.key]
    ? `var(--cat-${ENAMEL[category.key]})`
    : category.color;

/** What a medallion needs. Groceries has its own cart, apart from Food's bowl (ADR-087). */
export function medallionFor(category, subcategoryLabel) {
  if (subcategoryLabel === 'Groceries') {
    return { icon: 'cart', tone: 'leaf', color: 'var(--cat-groceries)' };
  }
  return { ...clayIcon(category.icon), color: categoryColor(category) };
}

const seedFor = (key) => CATEGORY_SEEDS.find((seed) => seed.key === key);

/** Older rows saved an icon's name ("Utensils") instead of an emoji. */
const savedIcon = (icon, key) =>
  icon && !/^[A-Za-z][A-Za-z0-9]*$/.test(icon.trim()) ? icon.trim() : (seedFor(key)?.icon ?? '📦');

const subcategory = (row, categoryId, at) => ({
  id: row.id,
  categoryId,
  userId: row.user_id ?? null,
  key: row.key,
  label: row.label,
  sortOrder: row.sort_order ?? at,
  isArchived: Boolean(row.is_archived),
});

const bySortOrder = (a, b) => a.sortOrder - b.sortOrder;

/**
 * The full list: the built-in categories with the ids this database gave them, then the person's
 * own. `hiddenIds` are built-in ones put away on this device.
 */
export function buildCategories(rows = [], subRows = [], hiddenIds = []) {
  const hidden = new Set(hiddenIds);
  const subsOf = (categoryId, seeds = []) => {
    const saved = subRows.filter((row) => row.category_id === categoryId);
    const missing = seeds.filter((seed) => !saved.some((row) => row.key === seed.key));
    return [...saved, ...missing]
      .map((row) => {
        const at = seeds.findIndex((seed) => seed.key === row.key);
        const sub = subcategory(row, categoryId, at);
        if (at >= 0) sub.sortOrder = at;
        return { ...sub, isArchived: sub.isArchived || hidden.has(sub.id) };
      })
      .sort(bySortOrder);
  };

  const builtIn = CATEGORY_SEEDS.map((seed, at) => {
    const row = rows.find((r) => !r.user_id && r.key === seed.key);
    const id = row?.id ?? seed.id;
    return {
      id,
      userId: null,
      key: seed.key,
      label: row?.label ?? seed.label,
      icon: savedIcon(row?.icon, seed.key),
      color: row?.color ?? seed.color,
      sortOrder: at,
      isArchived: Boolean(row?.is_archived) || hidden.has(id),
      subcategories: subsOf(id, seed.subcategories),
    };
  });

  const own = rows
    .filter((row) => row.user_id)
    .map((row) => ({
      id: row.id,
      userId: row.user_id,
      key: row.key,
      label: row.label,
      icon: savedIcon(row.icon, row.key),
      color: row.color || '#D3D3D8',
      sortOrder: CATEGORY_SEEDS.length + (row.sort_order ?? 0),
      isArchived: Boolean(row.is_archived),
      subcategories: subsOf(row.id),
    }))
    .sort(bySortOrder);

  return [...builtIn, ...own];
}

/** Names used before the categories were renamed. */
const LEGACY = { school: 'education', shopping: 'apparel', entertainment: 'culture' };

/** Finds a category by id, key or name. Anything unknown is Others. */
export function resolveCategory(categories, value, id) {
  const byId = id && categories.find((c) => c.id === id);
  if (byId) return byId;
  const wanted = (value ?? '').trim().toLowerCase();
  return (
    (wanted &&
      (categories.find((c) => c.id === wanted || c.key === wanted) ??
        categories.find((c) => c.label.toLowerCase() === wanted) ??
        categories.find((c) => c.key === LEGACY[wanted]))) ||
    categories.find((c) => c.key === 'others')
  );
}

/** A key that no other category uses: "Coffee shops" is "coffee_shops", then "coffee_shops_2". */
export function slugKey(label, taken) {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'category';
  let key = base;
  for (let n = 2; taken.includes(key); n += 1) key = `${base}_${n}`;
  return key;
}

/** Spending per category, largest first. */
export function totalsByCategory(expenses, categories) {
  const totals = new Map();
  for (const expense of expenses) {
    const category = resolveCategory(categories, expense.category, expense.categoryId);
    const sum = totals.get(category.id) ?? { category, amountCentavos: 0 };
    sum.amountCentavos += expense.amountCentavos;
    totals.set(category.id, sum);
  }
  return [...totals.values()].sort((a, b) => b.amountCentavos - a.amountCentavos);
}

/** The same, by the smaller label inside one category. */
export function totalsBySubcategory(expenses) {
  const totals = new Map();
  for (const expense of expenses) {
    const label = expense.subcategoryLabel ?? 'No subcategory';
    totals.set(label, (totals.get(label) ?? 0) + expense.amountCentavos);
  }
  return [...totals]
    .map(([label, amountCentavos]) => ({ label, amountCentavos }))
    .sort((a, b) => b.amountCentavos - a.amountCentavos);
}

/** Saved limits are keyed by category. Old names are moved to the current key. */
export function readLimits(saved, categories) {
  const limits = {};
  for (const [name, value] of Object.entries(saved ?? {})) {
    const centavos = Math.round(Number(value));
    if (centavos > 0) limits[resolveCategory(categories, name, name).key] = centavos;
  }
  return limits;
}
