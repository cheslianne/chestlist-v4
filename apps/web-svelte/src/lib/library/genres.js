import { BOOK_GENRES, BOOK_GENRE_LABEL } from '@chestlist/domain/books';

/** Genres that feel alike share one of the six paper colors. */
const PAPERS = {
  rose: ['romance', 'young_adult'],
  lilac: ['fantasy', 'poetry', 'horror'],
  sky: ['sci_fi', 'study', 'other_nonfiction'],
  sage: ['self_help', 'faith', 'biography'],
  butter: ['classics', 'historical', 'business'],
  peach: ['mystery', 'comics', 'other_fiction'],
};

const PAPER_OF = Object.fromEntries(
  Object.entries(PAPERS).flatMap(([paper, genres]) => genres.map((genre) => [genre, paper]))
);

export const genrePaper = (genre) => `var(--c-tag-${PAPER_OF[genre] ?? 'sky'})`;

export const GENRE_OPTIONS = BOOK_GENRES.map((value) => ({
  value,
  label: BOOK_GENRE_LABEL[value],
}));
