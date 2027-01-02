import { library } from '../api/library.js';
import { Resource } from './resource.svelte.js';

/** Books, quotes, pages read and the goal of one year. */
export const libraryYear = new Resource(library.year);

/** Runs a change and reads the library again. */
export async function changeLibrary(change) {
  const result = await change();
  await libraryYear.refresh();
  return result;
}
