import { bookCoverUrl } from '@chestlist/domain/books';

const CLOTH = [
  'var(--c-primary-btn)',
  'color-mix(in srgb, var(--c-secondary) 70%, #333)',
  'color-mix(in srgb, var(--c-water) 62%, #333)',
  'color-mix(in srgb, var(--c-sticky-border) 60%, #533)',
];

export const coverOf = (book, size = 'M') => bookCoverUrl(book.coverId, size) ?? book.coverUrl;

/** A book without a cover gets cloth. The same title always gets the same one. */
export function clothOf(title) {
  const sum = [...title].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return CLOTH[sum % CLOTH.length];
}
