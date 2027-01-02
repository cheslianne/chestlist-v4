import { layoutTimeGrid } from '@chestlist/domain/dayTimeline';

export const SNAP_MINUTES = 15;
const DAY_END = 24 * 60;

/** A drag in pixels as whole 15-minute steps. */
export const dragMinutes = (pixels, pixelsPerMinute) =>
  Math.round(pixels / pixelsPerMinute / SNAP_MINUTES) * SNAP_MINUTES;

/** A block moved by some minutes, same length, kept inside the day. */
export function moveWithinDay({ startMinute, endMinute }, minutes) {
  const length = endMinute - startMinute;
  const start = Math.min(DAY_END - length, Math.max(0, startMinute + minutes));
  return { startMinute: start, endMinute: start + length };
}

/**
 * Lanes for blocks that overlap. A short block is drawn taller than its time so it can be tapped,
 * so it counts as that long here and never covers the next one.
 */
export function placeInLanes(items, leastMinutes) {
  const places = layoutTimeGrid(
    items.map(({ id, startMinute, endMinute }) => ({
      id,
      startMinute,
      endMinute: Math.max(endMinute, startMinute + leastMinutes),
    }))
  );
  return new Map(places.map((place) => [place.id, place]));
}
