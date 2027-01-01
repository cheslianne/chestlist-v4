/**
 * One task list (ADR-046). Top 3 and the checklist are the same `tasks` rows:
 * starred tasks are the day's Top 3, the rest follow, and unfinished tasks from
 * earlier days sit in their own Overdue list. Chesty counts the day's list only. Zero I/O.
 */
import { computeChecklistProgress, type CompanionProgress } from './checklist.ts';
import { diffCalendarDays } from './dates.ts';
import type { PlannerTask, TaskPriority, TimeBlock } from './types.ts';

export const TOP_THREE_LIMIT = 3;
export const TASK_CATEGORIES = ['General', 'School Activity'] as const;

type TaskLike = Pick<
  PlannerTask,
  | 'id'
  | 'status'
  | 'isTopThree'
  | 'scheduledDate'
  | 'dueDate'
  | 'priority'
  | 'sortOrder'
  | 'createdAt'
>;

const PRIORITY_RANK: Record<TaskPriority, number> = { very_high: 0, high: 1, medium: 2, low: 3 };

/** The day a task belongs to: its scheduled day, else its due date, else none (Inbox). */
export function taskDay(task: Pick<PlannerTask, 'scheduledDate' | 'dueDate'>): string | null {
  return task.scheduledDate ?? task.dueDate ?? null;
}

/** Where she placed a task by hand. 0 means never placed, so it goes after the placed ones. */
export const placeOf = (task: Pick<PlannerTask, 'sortOrder'>): number =>
  task.sortOrder > 0 ? task.sortOrder : Number.MAX_SAFE_INTEGER;

/** Stars, then open tasks by priority, then done ones. Her own order breaks ties (ADR-083). */
function byListOrder<T extends TaskLike>(a: T, b: T): number {
  if (a.isTopThree !== b.isTopThree) return a.isTopThree ? -1 : 1;
  const doneA = a.status === 'done';
  const doneB = b.status === 'done';
  if (doneA !== doneB) return doneA ? 1 : -1;
  const byPlace = placeOf(a) - placeOf(b);
  if (a.isTopThree && byPlace !== 0) return byPlace;
  const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (p !== 0) return p;
  if (byPlace !== 0) return byPlace;
  return a.createdAt.localeCompare(b.createdAt);
}

export interface SplitTaskList<T> {
  /** Tasks for the chosen day: starred first, then open, then done. */
  day: T[];
  /** Unfinished tasks from days before `today`, newest day first. */
  overdue: T[];
}

/**
 * Splits tasks into the chosen day's list and the Overdue list.
 * `today` is the real current date (Manila); overdue never depends on the day being viewed.
 */
export function splitTaskList<T extends TaskLike>(
  tasks: readonly T[],
  selectedDate: string,
  today: string
): SplitTaskList<T> {
  const day = tasks.filter((t) => taskDay(t) === selectedDate).sort(byListOrder);
  const dayIds = new Set(day.map((t) => t.id));
  const overdue = tasks
    .filter((t) => {
      const d = taskDay(t);
      return !dayIds.has(t.id) && t.status !== 'done' && d !== null && d < today;
    })
    .sort((a, b) => {
      const byDay = (taskDay(b) ?? '').localeCompare(taskDay(a) ?? '');
      return byDay !== 0 ? byDay : byListOrder(a, b);
    });
  return { day, overdue };
}

/** Chesty's progress for the day's list. */
export function dayTaskProgress(
  dayTasks: readonly Pick<PlannerTask, 'status'>[]
): CompanionProgress {
  return computeChecklistProgress(dayTasks.map((t) => ({ completed: t.status === 'done' })));
}

/** Whether a task can be starred: at most 3 stars on the same day. Unstarring is always allowed. */
export function canStarTask(
  tasks: readonly TaskLike[],
  task: Pick<PlannerTask, 'id' | 'isTopThree' | 'scheduledDate' | 'dueDate'>
): boolean {
  if (task.isTopThree) return true;
  const day = taskDay(task);
  const starred = tasks.filter(
    (t) => t.id !== task.id && t.isTopThree && taskDay(t) === day
  ).length;
  return starred < TOP_THREE_LIMIT;
}

/** High and Urgent, or starred: what "top priority" means in every view. */
export function isTopPriority(
  item: Pick<PlannerTask, 'priority'> & { isTopThree?: boolean }
): boolean {
  return Boolean(item.isTopThree) || PRIORITY_RANK[item.priority] <= PRIORITY_RANK.high;
}

/** A starred task is at least High. Urgent stays Urgent. */
export function starredPriority(priority: TaskPriority): TaskPriority {
  return priority === 'very_high' ? 'very_high' : 'high';
}

/** Where a newly starred task goes: after the day's other stars. */
export function starPlace(
  tasks: readonly TaskLike[],
  task: Pick<PlannerTask, 'id' | 'scheduledDate' | 'dueDate'>
): number {
  const places = tasks
    .filter((t) => t.id !== task.id && t.isTopThree && taskDay(t) === taskDay(task))
    .map((t) => t.sortOrder);
  return places.length > 0 && places.every((p) => p > 0) ? Math.max(...places) + 1 : 0;
}

export interface TaskMove {
  id: string;
  sortOrder: number;
  priority?: TaskPriority;
}

/**
 * What to save after she drags `movedId` inside `ordered` (the starred tasks, or the other open
 * tasks, in their new order). An unstarred task dropped among another priority takes it. Returns
 * only the tasks that change.
 */
export function planTaskArrange(
  ordered: readonly Pick<PlannerTask, 'id' | 'priority' | 'isTopThree' | 'sortOrder'>[],
  movedId: string
): TaskMove[] {
  const at = ordered.findIndex((t) => t.id === movedId);
  if (at < 0) return [];
  const moved = ordered[at];
  let priority = moved.priority;
  if (!moved.isTopThree) {
    const above = ordered[at - 1]?.priority;
    const below = ordered[at + 1]?.priority;
    if (above && PRIORITY_RANK[priority] < PRIORITY_RANK[above]) priority = above;
    else if (below && PRIORITY_RANK[priority] > PRIORITY_RANK[below]) priority = below;
  }
  return ordered.flatMap((t, i) => {
    const newPriority = t.id === movedId && priority !== t.priority ? { priority } : {};
    return t.sortOrder === i + 1 && !('priority' in newPriority)
      ? []
      : [{ id: t.id, sortOrder: i + 1, ...newPriority }];
  });
}

export interface CalendarDay<T, B> {
  blocks: B[];
  tasks: T[];
  /** Planned items left out because they are not top priority. */
  hiddenCount: number;
}

/**
 * Her own plans for one calendar day: top priority only, and a task with a block that day shows
 * once, as the block. Imported timetables always show, because she never gave them a priority.
 */
export function calendarDay<
  T extends Pick<PlannerTask, 'id' | 'priority' | 'isTopThree' | 'scheduledDate' | 'status'>,
  B extends Pick<TimeBlock, 'taskId' | 'priority' | 'planDate' | 'source'>,
>(tasks: readonly T[], blocks: readonly B[], date: string): CalendarDay<T, B> {
  const starred = new Set(tasks.filter((t) => t.isTopThree).map((t) => t.id));
  const dayBlocks = blocks.filter((b) => b.planDate === date);
  const planned = new Set(dayBlocks.map((b) => b.taskId).filter(Boolean));
  const dayTasks = tasks.filter(
    (t) => t.scheduledDate === date && t.status !== 'done' && !planned.has(t.id)
  );
  const shownBlocks = dayBlocks.filter(
    (b) =>
      b.source === 'ics_import' ||
      isTopPriority({ priority: b.priority, isTopThree: !!b.taskId && starred.has(b.taskId) })
  );
  const shownTasks = dayTasks.filter(isTopPriority);
  return {
    blocks: shownBlocks,
    tasks: shownTasks,
    hiddenCount: dayBlocks.length - shownBlocks.length + (dayTasks.length - shownTasks.length),
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 15 · 1 day ago" for the Overdue list. */
export function overdueLabel(day: string, today: string): string {
  const [, m, d] = day.split('-').map(Number);
  const ago = diffCalendarDays(day, today);
  return `${MONTHS[(m || 1) - 1]} ${d} · ${ago} day${ago === 1 ? '' : 's'} ago`;
}
