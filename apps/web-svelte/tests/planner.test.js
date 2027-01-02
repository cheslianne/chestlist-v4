import { describe, expect, it } from 'vitest';
import { calendarItems, monthDates, openTasks, weekDates } from '../src/lib/planner/calendar.js';
import {
  blockTimes,
  changedFields,
  monthName,
  shiftMonth,
  toTimeField,
} from '../src/lib/planner/choices.js';
import { datesOfMonth, longerStamps } from '../src/lib/planner/habit-dates.js';
import { copyableMeals, saveMeals } from '../src/lib/planner/meal-copies.js';
import { dragMinutes, moveWithinDay, placeInLanes } from '../src/lib/planner/time-grid.js';

const TODAY = '2027-01-06';
const task = (id, fields) => ({
  id,
  title: id,
  category: 'General',
  priority: 'medium',
  status: 'not_started',
  isTopThree: false,
  scheduledDate: TODAY,
  dueDate: TODAY,
  sortOrder: 0,
  ...fields,
});
const block = (id, fields) => ({
  id,
  title: id,
  category: 'General',
  planDate: TODAY,
  taskId: null,
  priority: 'high',
  startMinute: 540,
  endMinute: 600,
  isCompleted: false,
  ...fields,
});

describe('time blocks', () => {
  it('read and write time fields, with midnight as the end of the day', () => {
    expect(toTimeField(545)).toBe('09:05');
    expect(blockTimes('23:00', '00:00')).toEqual({ startMinute: 1380, endMinute: 1440 });
    expect(blockTimes('10:00', '09:00')).toBeNull();
    expect(blockTimes('', '09:00')).toBeNull();
  });

  it('move in steps of 15 minutes and stay inside the day', () => {
    expect(dragMinutes(20, 1)).toBe(15);
    expect(moveWithinDay({ startMinute: 30, endMinute: 90 }, -60)).toEqual({
      startMinute: 0,
      endMinute: 60,
    });
    expect(moveWithinDay({ startMinute: 1380, endMinute: 1425 }, 60).endMinute).toBe(1440);
  });

  it('sit side by side when a short one is drawn taller than its time', () => {
    const items = [block('a', { endMinute: 545 }), block('b', { startMinute: 550 })];
    const lanes = placeInLanes(items, 30);
    expect(lanes.get('a').lane).not.toBe(lanes.get('b').lane);
  });

  it('send only what changed', () => {
    expect(changedFields({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual({ b: 3 });
  });
});

describe('months', () => {
  it('stay in range when the next month is shorter', () => {
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftMonth('2027-01-15', -1)).toBe('2026-12-15');
    expect(monthName('2027-01')).toBe('January 2027');
  });

  it('fill whole weeks that start on Monday', () => {
    const dates = monthDates('2027-01-06');
    expect([dates[0], dates.at(-1), dates.length]).toEqual(['2026-12-28', '2027-01-31', 35]);
    expect(weekDates('2027-01-03')[0]).toBe('2026-12-28');
  });

  it('give habits their stamps', () => {
    expect(datesOfMonth('2028-02')).toHaveLength(29);
    expect(longerStamps('weekly', '2027-02').map((s) => s.date.slice(8))).toEqual([
      '01',
      '08',
      '15',
      '22',
    ]);
    expect(longerStamps('yearly', '2027-05')[3]).toEqual({
      date: '2027-10-01',
      label: 'Quarter 4',
    });
  });
});

describe('the calendar', () => {
  it('shows a linked block and task once, only for top priorities', () => {
    const { items } = calendarItems(
      {
        tasks: [task('linked', { priority: 'high' }), task('small')],
        blocks: [block('b', { taskId: 'linked' })],
        events: [{ id: 'g', date: TODAY, title: 'Class', allDay: false, startMinute: 480 }],
        markers: [],
      },
      TODAY
    );
    expect(items.map((item) => item.id)).toEqual(['g', 'b']);
  });

  it('filters open tasks by day and sorts by priority', () => {
    const tasks = [
      task('low', { priority: 'low' }),
      task('urgent', { priority: 'very_high' }),
      task('late', { scheduledDate: '2027-01-05', dueDate: null }),
      task('someday', { scheduledDate: null, dueDate: null }),
      task('done', { status: 'done' }),
    ];
    const ids = (filter) => openTasks(tasks, filter, TODAY).map((t) => t.id);
    expect(ids('all')).toEqual(['urgent', 'late', 'someday', 'low']);
    expect(ids('today')).toEqual(['urgent', 'low']);
    expect(ids('yesterday')).toEqual(['late']);
    expect(ids('overdue')).toEqual(['late']);
    expect(ids('undated')).toEqual(['someday']);
  });
});

describe('copying last week', () => {
  it('fills only empty boxes from today on', () => {
    const meal = (date, title) => ({ id: date, date, slot: 'lunch', title });
    const copied = copyableMeals({
      weekStart: '2027-01-04',
      lastWeek: [
        meal('2026-12-28', 'Too late'),
        meal('2026-12-31', 'Adobo'),
        meal('2027-01-01', 'Taken'),
      ],
      thisWeek: [meal('2027-01-08', 'Sinigang')],
      expenses: [],
      today: TODAY,
    });
    expect(copied).toEqual([{ date: '2027-01-07', slot: 'lunch', title: 'Adobo' }]);
  });

  it('reports only the meals that were saved', async () => {
    const meals = Array.from({ length: 7 }, (_, i) => ({ date: String(i), slot: 's', title: 't' }));
    let running = 0;
    let most = 0;
    const saved = await saveMeals(meals, async (date) => {
      most = Math.max(most, ++running);
      await Promise.resolve();
      running -= 1;
      if (date === '3') throw new Error('offline');
    });
    expect(saved).toHaveLength(6);
    expect(most).toBe(5);
  });
});
