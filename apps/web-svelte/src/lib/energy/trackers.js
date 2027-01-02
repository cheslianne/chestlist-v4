import { GRID_TRACKERS, habitTracker, summarizeTracker } from '@chestlist/domain/checkins';
import { plainText } from '../plain-text.js';

const GROUPS = ['Feelings', 'Body', 'Habits', 'Growth', 'Life & fun'];

/** Everything that can be drawn as a year, in one grouped list (ADR-086). */
export function trackerGroups(habits) {
  const all = [...GRID_TRACKERS, ...habits.map(habitTracker)];
  return GROUPS.map((group) => ({
    group,
    trackers: all.filter((tracker) => tracker.group === group),
  })).filter(({ trackers }) => trackers.length > 0);
}

/** One line about the year, or null when nothing is logged. */
export function trackerSummary(tracker, days) {
  const logged = days.filter((day) => tracker.colorsFor(day).length > 0).length;
  if (logged === 0) return null;
  if (tracker.key.startsWith('habit:')) return `Done on ${logged} ${logged === 1 ? 'day' : 'days'}`;
  return plainText(summarizeTracker(tracker.key, days));
}

/** Up to three stripes in one small square. */
export function stripes(colors) {
  if (colors.length === 0) return undefined;
  const width = 100 / colors.length;
  const stops = colors.map((color, at) => `${color} ${at * width}% ${(at + 1) * width}%`);
  return `linear-gradient(135deg, ${stops.join(', ')})`;
}

export const MONTHS = Array.from({ length: 12 }, (_, at) => {
  const number = String(at + 1).padStart(2, '0');
  const name = (month) =>
    new Date(Date.UTC(2027, at, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month });
  return { number, short: name('short'), letter: name('narrow') };
});

export const isRealDate = (date) => {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
};
