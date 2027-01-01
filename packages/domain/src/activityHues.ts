/**
 * Soft category colors for Planner (ADR-084). They are the same pastels Finances uses, so a meal
 * in the time plan and Food in the budget share one color. Values live in themes.css as --hue-*.
 */
export type ActivityHue =
  | 'coral'
  | 'tangerine'
  | 'butter'
  | 'olive'
  | 'sage'
  | 'mint'
  | 'sky'
  | 'denim'
  | 'lilac'
  | 'peony'
  | 'rose'
  | 'orchid'
  | 'cocoa'
  | 'stone';

const BY_CATEGORY: Readonly<Record<string, ActivityHue>> = {
  meals: 'coral',
  'school activity': 'lilac',
  study: 'lilac',
  work: 'denim',
  skincare: 'peony',
  walk: 'olive',
  workout: 'rose',
  reading: 'mint',
  church: 'butter',
  chores: 'cocoa',
  errands: 'sky',
  'self-care': 'orchid',
  'family & friends': 'tangerine',
  money: 'sage',
};

/** First match wins, so "Clean dishes and fix bookshelf" is a chore. */
const BY_WORDS: ReadonlyArray<[RegExp, ActivityHue]> = [
  [/\b(clean|chores?|laundry|dishes|tidy)/i, 'cocoa'],
  [/\b(breakfast|lunch|dinner|merienda|meals?|eat|snacks?|cook)/i, 'coral'],
  [/\b(study|school|class|exams?|thesis|capstone|homework)\b/i, 'lilac'],
  [/\b(walk|jog)/i, 'olive'],
  [/\b(workout|gym|exercise|stretch|yoga)/i, 'rose'],
  [/\b(nap|sleep|rest|bath|shower)\b/i, 'orchid'],
  [/\b(budget|allowance|pay|bills?|bank|savings?)\b/i, 'sage'],
  [/\b(church|pray|mass)\b/i, 'butter'],
  [/\b(errands?|grocer\w*|buy|commute)\b/i, 'sky'],
  [/\b(read|reading|books?)\b/i, 'mint'],
  [/\b(family|friends?)\b/i, 'tangerine'],
];

const fromWords = (text: string) => BY_WORDS.find(([pattern]) => pattern.test(text))?.[1];

/** The chosen category decides. A General, custom or untagged item is read from its words. */
export function activityHue(category: string | null | undefined, title = ''): ActivityHue {
  const name = (category ?? '').trim();
  return BY_CATEGORY[name.toLowerCase()] ?? fromWords(name) ?? fromWords(title) ?? 'stone';
}

export const activityColor = (category: string | null | undefined, title = ''): string =>
  `var(--hue-${activityHue(category, title)})`;
