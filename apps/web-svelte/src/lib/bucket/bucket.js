import { BUCKET_CATEGORIES, BUCKET_CATEGORY_LABEL } from '@chestlist/domain/pursuits';

export const CATEGORY_OPTIONS = BUCKET_CATEGORIES.map((value) => ({
  value,
  label: BUCKET_CATEGORY_LABEL[value],
}));

/** How much of the wish its savings jar holds. Null without a jar or a target. */
export function jarProgress(item, goals) {
  const jar = goals.find((goal) => goal.id === item.savingsGoalId);
  const target = item.costCentavos || jar?.targetCentavos;
  if (!jar || !target) return null;
  const saved = Math.max(0, jar.savedCentavos);
  return { name: jar.title, saved, target, percent: Math.min(100, (saved / target) * 100) };
}

/** Nearest year first, then wishes without a year. */
export const byYear = (items) =>
  [...items].sort(
    (a, b) => (a.targetYear ?? 9999) - (b.targetYear ?? 9999) || a.title.localeCompare(b.title)
  );
