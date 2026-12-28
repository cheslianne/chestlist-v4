/** Book cloth, in shelf order. Every tone comes from the theme, so shelves recolour with it. */
export const SPINE_TONES = [
  'color-mix(in srgb, var(--c-primary-btn) 85%, var(--c-tertiary))',
  'color-mix(in srgb, var(--c-secondary) 80%, var(--c-tertiary))',
  'color-mix(in srgb, var(--c-water) 75%, var(--c-tertiary))',
  'color-mix(in srgb, var(--c-sticky-border) 80%, var(--c-tertiary))',
];

/** Cloth for a month with nothing in it yet. `.sk-spine--empty` pales it. */
const EMPTY_TONES = ['var(--c-primary)', 'var(--c-secondary)', 'var(--c-water)', 'var(--c-sticky-border)'];

export const emptyCloth = (index: number): Record<string, string> => ({
  '--cloth': EMPTY_TONES[index % EMPTY_TONES.length]!,
});
