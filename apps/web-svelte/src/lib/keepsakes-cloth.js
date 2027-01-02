/** Cloth for a book with nothing in it yet. Every tone comes from the theme. */
const TONES = [
  'var(--c-primary)',
  'var(--c-secondary)',
  'var(--c-water)',
  'var(--c-sticky-border)',
];

export const emptyCloth = (at) => TONES[at % TONES.length];
