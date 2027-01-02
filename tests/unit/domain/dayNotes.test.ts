import { describe, expect, it } from 'vitest';
import {
  findFirstThingTask,
  firstThingTitle,
  hasDayNotes,
  pastDayNotes,
  pastDaySummary,
  planFirstThing,
  type DayNotes,
} from '@chestlist/domain/dayNotes';

const notes = (planDate: string, patch: Partial<DayNotes> = {}): DayNotes => ({
  planDate,
  dailyNotes: '',
  eodWin: '',
  eodGratitude: '',
  eodTomorrowPlan: '',
  ...patch,
});
const DAY = '2027-01-03';
const task = (id: string, title: string, status: 'not_started' | 'done' = 'not_started') => ({
  id,
  title,
  status,
  scheduledDate: DAY,
  dueDate: DAY,
});

describe('notes and end of day (ADR-092)', () => {
  it('sums up a past day by its win, or else by the first thing written', () => {
    const day = notes(DAY, { dailyNotes: 'Bring the form', eodWin: ' Ran 9 km ' });
    expect(pastDaySummary(day)).toEqual({ field: 'eodWin', text: 'Ran 9 km', more: 1 });
    expect(pastDaySummary(notes(DAY, { eodGratitude: 'Sisig' }))).toEqual({
      field: 'eodGratitude',
      text: 'Sisig',
      more: 0,
    });
  });

  it('counts a day as saved only when something is written', () => {
    expect(hasDayNotes(notes(DAY))).toBe(false);
    expect(hasDayNotes(notes(DAY, { eodWin: '  ' }))).toBe(false);
    expect(hasDayNotes(notes(DAY, { eodGratitude: 'sisig' }))).toBe(true);
  });

  it('lists earlier days newest first, without empty days or the day itself', () => {
    const list = pastDayNotes(
      [
        notes('2027-01-01', { eodWin: 'a' }),
        notes('2027-01-02'),
        notes('2026-12-31', { dailyNotes: 'b' }),
        notes(DAY, { eodWin: 'today' }),
      ],
      DAY
    );
    expect(list.map((d) => d.planDate)).toEqual(['2027-01-01', '2026-12-31']);
  });

  it('makes one task for the next day and never a second one for the same text', () => {
    expect(planFirstThing([], DAY, '', ' Tidy up bed ')).toEqual({
      kind: 'create',
      title: 'Tidy up bed',
    });
    const tasks = [task('t1', 'tidy up bed')];
    expect(planFirstThing(tasks, DAY, '', 'Tidy up bed')).toEqual({ kind: 'none' });
    expect(findFirstThingTask(tasks, '2027-01-04', 'Tidy up bed')).toBeUndefined();
  });

  it('renames the open task when reworded, and leaves done tasks and cleared text alone', () => {
    const open = [task('t1', 'Tidy up bed')];
    expect(planFirstThing(open, DAY, 'Tidy up bed', 'Fold clothes')).toEqual({
      kind: 'rename',
      taskId: 't1',
      title: 'Fold clothes',
    });
    expect(
      planFirstThing([task('t1', 'Tidy up bed', 'done')], DAY, 'Tidy up bed', 'Fold clothes').kind
    ).toBe('create');
    expect(planFirstThing(open, DAY, 'Tidy up bed', '')).toEqual({ kind: 'none' });
  });

  it('fits long text into a task title', () => {
    expect(firstThingTitle('x'.repeat(500))).toHaveLength(220);
  });
});
