import { LIFE_AREAS_ORDER } from '@chestlist/domain/goals';
import { LIFE_AREA_META, PRIORITY_META } from '@chestlist/domain/planner';

export const PRIORITIES = Object.entries(PRIORITY_META).map(([value, meta]) => ({
  value,
  label: meta.shortLabel,
}));

export const AREAS = LIFE_AREAS_ORDER.map((value) => ({
  value,
  label: LIFE_AREA_META[value].label,
}));

const MINUTES_IN_DAY = 24 * 60;

/** 545 → '09:05', the way a time field writes it. Midnight at the end of a day is '00:00'. */
export const toTimeField = (minute) =>
  [Math.floor((minute % MINUTES_IN_DAY) / 60), minute % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

export const fromTimeField = (text) => {
  const [hours, minutes] = text.split(':').map(Number);
  return hours * 60 + minutes;
};

/** Start and end of a block, or null when the end is not after the start. */
export function blockTimes(start, end) {
  if (!start || !end) return null;
  const startMinute = fromTimeField(start);
  const endMinute = fromTimeField(end) || MINUTES_IN_DAY;
  return endMinute > startMinute ? { startMinute, endMinute } : null;
}

/** Only the fields that differ, so a linked copy keeps the rest (ADR-083). */
export const changedFields = (before, next) =>
  Object.fromEntries(Object.entries(next).filter(([key, value]) => before[key] !== value));

/** The same day some months away, or the last day of a shorter month. */
export function shiftMonth(date, months) {
  const [year, month, dayNumber] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0));
  last.setUTCDate(Math.min(dayNumber, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

/** 'January 2027' for any date in that month. */
export const monthName = (date) =>
  new Date(`${date.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
