import { cravings as cravingsApi } from '../api/cravings.js';
import { energyDay } from '../api/energy.js';
import { goals as goalsApi, letters, vision } from '../api/goals.js';
import { fetchCheckin, saveCheckin, sendWaitingCheckins } from '../api/checkins.js';
import { review } from '../api/planner.js';
import { Resource } from './resource.svelte.js';

/** Things kept by year or by day, outside the planner itself. */
export const goalYear = new Resource(goalsApi.year);
export const visionYear = new Resource(vision.year);
export const letterYear = new Resource(letters.year);
export const cravingYear = new Resource(cravingsApi.year);
export const energy = new Resource(energyDay);
export const weekReview = new Resource(review.week);
export const checkin = new Resource(fetchCheckin);

export async function saveDayCheckin(save) {
  const saved = await saveCheckin(save);
  checkin.patch((current) => ({ ...current, ...saved }));
  return saved;
}

/** Check-ins written without a connection are sent when it returns. */
export async function syncCheckins() {
  if ((await sendWaitingCheckins()) > 0) await checkin.refresh();
}
