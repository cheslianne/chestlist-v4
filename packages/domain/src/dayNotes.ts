/** Notes and end of day (ADR-092): what counts as saved, and where tomorrow's first thing goes. Zero I/O. */
import { taskDay } from './taskList.ts';
import type { DailyPlan, PlannerTask } from './types.ts';

export type DayNotes = Pick<
  DailyPlan,
  'planDate' | 'dailyNotes' | 'eodWin' | 'eodGratitude' | 'eodTomorrowPlan'
>;
export type DayNoteField = Exclude<keyof DayNotes, 'planDate'>;

export const DAY_NOTE_FIELDS = [
  'dailyNotes',
  'eodWin',
  'eodGratitude',
  'eodTomorrowPlan',
] as const satisfies readonly DayNoteField[];

/** How many days back earlier notes are listed. */
export const PAST_NOTES_DAYS = 30;
const MAX_TASK_TITLE = 220;

export function hasDayNotes(notes: DayNotes): boolean {
  return DAY_NOTE_FIELDS.some((f) => notes[f].trim() !== '');
}

/** Days before `date` with something written, newest first, without the rest of the daily plan. */
export function pastDayNotes(plans: readonly DayNotes[], date: string): DayNotes[] {
  return plans
    .filter((p) => p.planDate < date && hasDayNotes(p))
    .sort((a, b) => b.planDate.localeCompare(a.planDate))
    .map(({ planDate, dailyNotes, eodWin, eodGratitude, eodTomorrowPlan }) => ({
      planDate,
      dailyNotes,
      eodWin,
      eodGratitude,
      eodTomorrowPlan,
    }));
}

/** One line for a past day: its win, or else the first thing written, and how many others it has. */
export function pastDaySummary(notes: DayNotes): {
  field: DayNoteField;
  text: string;
  more: number;
} {
  const written = DAY_NOTE_FIELDS.filter((f) => notes[f].trim() !== '');
  const field = written.includes('eodWin') ? 'eodWin' : (written[0] ?? 'dailyNotes');
  return { field, text: notes[field].trim(), more: Math.max(written.length - 1, 0) };
}

/** "First thing tomorrow" as a task title: one line that fits a task. */
export const firstThingTitle = (text: string): string =>
  text.replace(/\s+/g, ' ').trim().slice(0, MAX_TASK_TITLE).trim();

type TaskLike = Pick<PlannerTask, 'id' | 'title' | 'status' | 'scheduledDate' | 'dueDate'>;

/** The task on `day` that holds this first thing, if there is one. */
export function findFirstThingTask<T extends TaskLike>(
  tasks: readonly T[],
  day: string,
  text: string
): T | undefined {
  const title = firstThingTitle(text).toLowerCase();
  if (!title) return undefined;
  return tasks.find((t) => taskDay(t) === day && t.title.trim().toLowerCase() === title);
}

export type FirstThingChange =
  | { kind: 'none' }
  | { kind: 'create'; title: string }
  | { kind: 'rename'; taskId: string; title: string };

/**
 * What to do with the next day's tasks after saving. The same text never makes a second task, and
 * rewording renames the open task made earlier. Clearing the text leaves the task alone.
 */
export function planFirstThing(
  tasks: readonly TaskLike[],
  day: string,
  previous: string,
  next: string
): FirstThingChange {
  const title = firstThingTitle(next);
  if (!title || findFirstThingTask(tasks, day, next)) return { kind: 'none' };
  const earlier = findFirstThingTask(tasks, day, previous);
  return earlier && earlier.status !== 'done'
    ? { kind: 'rename', taskId: earlier.id, title }
    : { kind: 'create', title };
}
