import { activityColor } from '@chestlist/domain/activityHues';
import { addCalendarDays, getManilaWeekBounds } from '@chestlist/domain/dates';
import { PRIORITY_META, buildQuietFinanceMarkers } from '@chestlist/domain/planner';
import { calendarDay, taskDay } from '@chestlist/domain/taskList';

const DAYS_IN_WEEK = 7;

export const weekDates = (date) => {
  const { weekStart } = getManilaWeekBounds(date);
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) => addCalendarDays(weekStart, i));
};

/** Whole weeks, Monday first, that cover the month of `date`. */
export function monthDates(date) {
  const first = `${date.slice(0, 7)}-01`;
  const weeks = [];
  let start = getManilaWeekBounds(first).weekStart;
  do {
    weeks.push(weekDates(start));
    start = addCalendarDays(start, DAYS_IN_WEEK);
  } while (start.slice(0, 7) === date.slice(0, 7));
  return weeks.flat();
}

/** Debt due dates and savings deadlines, from what is still open. */
export const moneyDates = (debts, goals) =>
  buildQuietFinanceMarkers({
    debts,
    savingsGoals: goals.map((goal) => ({ ...goal, isCompleted: goal.isReached })),
  });

/**
 * What the calendar shows on a day: top-priority plans once each (ADR-083), everything from Google,
 * and money dates. `hiddenCount` is how many other plans wait in Today.
 */
export function calendarItems({ tasks, blocks, events, markers }, date) {
  const plans = calendarDay(tasks, blocks, date);
  return {
    hiddenCount: plans.hiddenCount,
    items: [
      ...plans.blocks.map((block) => ({
        id: block.id,
        kind: 'block',
        title: block.title,
        startMinute: block.startMinute,
        color: activityColor(block.category, block.title),
        isDone: block.isCompleted,
      })),
      ...events
        .filter((event) => event.date === date)
        .map((event) => ({
          id: event.id,
          kind: 'google',
          title: event.title,
          startMinute: event.allDay ? null : event.startMinute,
          color: 'var(--c-muted)',
        })),
      ...plans.tasks.map((task) => ({
        id: task.id,
        kind: 'task',
        title: task.title,
        startMinute: null,
        color: activityColor(task.category, task.title),
      })),
      ...markers
        .filter((marker) => marker.date === date)
        .map((marker) => ({
          id: marker.id,
          kind: 'money',
          title: marker.title,
          amountCentavos: marker.amountCentavos,
          startMinute: null,
          color: 'var(--hue-sage)',
          href: marker.targetSubTab === 'savings' ? '/finances/savings' : '/finances/debt-wallet',
        })),
    ].sort((a, b) => (a.startMinute ?? -1) - (b.startMinute ?? -1)),
  };
}

const RANK = Object.keys(PRIORITY_META);

export const OPEN_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'undated', label: 'No date' },
];

/** Open tasks for one filter (ADR-086): by priority, then by day, undated last. */
export function openTasks(tasks, filter, today) {
  const isShown = {
    all: () => true,
    today: (date) => date === today,
    yesterday: (date) => date === addCalendarDays(today, -1),
    overdue: (date) => date !== null && date < today,
    undated: (date) => date === null,
  }[filter];
  return tasks
    .filter((task) => task.status !== 'done' && isShown(taskDay(task)))
    .sort(
      (a, b) =>
        RANK.indexOf(a.priority) - RANK.indexOf(b.priority) ||
        (taskDay(a) ?? '9999').localeCompare(taskDay(b) ?? '9999')
    );
}
