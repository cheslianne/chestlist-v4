/** One color per kind of thing, shared by Finances and Planner. Values live in themes.css as --hue-*. */
export const CATEGORY_HUES = [
  'coral',
  'tangerine',
  'butter',
  'olive',
  'sage',
  'teal',
  'sky',
  'denim',
  'lilac',
  'plum',
  'peony',
  'berry',
  'cocoa',
  'stone',
] as const;
export type CategoryHue = (typeof CATEGORY_HUES)[number];

const EXPENSE_HUES: ReadonlyArray<[RegExp, CategoryHue]> = [
  [/^grocer/i, 'sage'],
  [/^food/i, 'coral'],
  [/^social/i, 'tangerine'],
  [/^pet/i, 'olive'],
  [/^transport/i, 'sky'],
  [/^(culture|fun|entertainment)/i, 'plum'],
  [/^household/i, 'cocoa'],
  [/^(apparel|shopping)/i, 'denim'],
  [/^(beauty|personal care)/i, 'peony'],
  [/^health/i, 'teal'],
  [/^(education|school)/i, 'lilac'],
  [/^(load|bills|utilit)/i, 'butter'],
  [/^gift/i, 'berry'],
  [/^other/i, 'stone'],
];

const ACTIVITY_HUES: Readonly<Record<string, CategoryHue>> = {
  'school activity': 'lilac',
  study: 'lilac',
  work: 'denim',
  skincare: 'peony',
  walk: 'olive',
  workout: 'teal',
  reading: 'plum',
  church: 'butter',
  chores: 'cocoa',
  errands: 'sky',
  'self-care': 'berry',
  'family & friends': 'tangerine',
  money: 'sage',
  meals: 'coral',
};

const TITLE_HUES: ReadonlyArray<[RegExp, CategoryHue]> = [
  [/breakfast|lunch|dinner|merienda|meal|\beat|snack|cook/i, 'coral'],
  [/clean|chore|laundry|dishes|tidy/i, 'cocoa'],
  [/study|school|class|exam|thesis|capstone|homework/i, 'lilac'],
  [/\bwalk|jog/i, 'olive'],
  [/workout|gym|exercise|stretch|yoga/i, 'teal'],
  [/\bnap|sleep|rest\b|bath|shower/i, 'berry'],
  [/budget|allowance|\bpay|bills?\b|bank|saving/i, 'sage'],
  [/church|pray|mass\b/i, 'butter'],
  [/errand|grocer|\bbuy|commute/i, 'sky'],
  [/\bread/i, 'plum'],
];

export const expenseHue = (name: string): CategoryHue | null =>
  EXPENSE_HUES.find(([p]) => p.test(name))?.[1] ?? null;

/** The chosen category decides; a General or untagged item falls back to its title. */
export const activityHue = (category: string | null | undefined, title = ''): CategoryHue =>
  ACTIVITY_HUES[(category ?? '').toLowerCase()] ??
  TITLE_HUES.find(([p]) => p.test(title))?.[1] ??
  'stone';

/** Full-strength color for charts, meters and block edges. */
export const expenseColor = (name: string, saved?: string): string => {
  const hue = expenseHue(name);
  return hue ? `var(--hue-${hue})` : (saved ?? 'var(--hue-stone)');
};
