import { bucket } from '../api/bucket.js';
import { learning } from '../api/learning.js';
import { Resource } from './resource.svelte.js';

export const courses = new Resource(learning.all);
export const bucketItems = new Resource(bucket.all);

/** Runs a change and reads the list again. */
const thenRefresh = (resource) => async (change) => {
  const result = await change();
  await resource.refresh();
  return result;
};
export const changeCourses = thenRefresh(courses);
export const changeBucket = thenRefresh(bucketItems);
