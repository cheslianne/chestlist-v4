import { bookshelf } from '../api/bookshelf.js';
import { Resource } from './resource.svelte.js';

export const bookshelfYear = new Resource(bookshelf.year);
/** One open book, by 'YYYY-MM'. */
export const photoBook = new Resource(bookshelf.book);

export const refreshBookshelf = () => Promise.all([photoBook.refresh(), bookshelfYear.refresh()]);

/** Runs a change, then reads the book and its spine again. */
export async function changeBook(change) {
  await change();
  await refreshBookshelf();
}
