import { describe, expect, it } from 'vitest';
import {
  calendarDay,
  planTaskArrange,
  splitTaskList,
  starPlace,
  starredPriority,
} from '@chestlist/domain/taskList';
import {
  blockPatchFromTask,
  taskFromBlock,
  taskPatchFromBlock,
} from '@chestlist/domain/taskBlocks';
import type { PlannerTask, TimeBlock } from '@chestlist/domain/types';

const DAY = '2027-01-02';
const NOW = '2027-01-02T00:00:00.000Z';

function task(id: string, patch: Partial<PlannerTask> = {}): PlannerTask {
  return {
    id,
    projectId: null,
    title: id,
    category: 'General',
    priority: 'medium',
    status: 'not_started',
    wasStartedBefore: false,
    isTopThree: false,
    scheduledDate: DAY,
    dueDate: DAY,
    estimatedMinutes: null,
    completedAt: null,
    deferredFromWeek: null,
    sortOrder: 0,
    createdAt: NOW,
    ...patch,
  };
}

function block(id: string, patch: Partial<TimeBlock> = {}): TimeBlock {
  return {
    id,
    planDate: DAY,
    taskId: null,
    title: id,
    lifeArea: null,
    category: null,
    priority: 'high',
    startMinute: 300,
    endMinute: 420,
    color: '#B85D43',
    source: 'manual',
    isCompleted: false,
    ...patch,
  };
}

const dayIds = (tasks: PlannerTask[]) => splitTaskList(tasks, DAY, DAY).day.map((t) => t.id);

/** Applies a plan the way the app saves it. */
function arrange(ordered: PlannerTask[], movedId: string): PlannerTask[] {
  const moves = new Map(planTaskArrange(ordered, movedId).map((m) => [m.id, m]));
  return ordered.map((t) => ({ ...t, ...moves.get(t.id) }));
}

describe('task order and arranging (ADR-083)', () => {
  it('lists stars, then Urgent, High, Medium and Low, with her own order inside each', () => {
    const tasks = [
      task('low', { priority: 'low' }),
      task('high-new', { priority: 'high' }),
      task('high-2', { priority: 'high', sortOrder: 2 }),
      task('high-1', { priority: 'high', sortOrder: 1 }),
      task('urgent', { priority: 'very_high' }),
      task('star-2', { isTopThree: true, priority: 'very_high', sortOrder: 2 }),
      task('star-1', { isTopThree: true, priority: 'high', sortOrder: 1 }),
    ];
    expect(dayIds(tasks)).toEqual([
      'star-1',
      'star-2',
      'urgent',
      'high-1',
      'high-2',
      'high-new',
      'low',
    ]);
  });

  it('gives a dragged task the priority of the place it lands in, and the order survives a reload', () => {
    const high = task('high', { priority: 'high' });
    const medium = task('medium');
    const low = task('low', { priority: 'low' });

    const raised = arrange([low, high, medium], 'low');
    expect(raised[0].priority).toBe('high');
    expect(dayIds(raised)).toEqual(['low', 'high', 'medium']);

    const lowered = arrange([medium, high, low], 'high');
    expect(lowered[1].priority).toBe('medium');
    expect(dayIds(lowered)).toEqual(['medium', 'high', 'low']);
  });

  it('keeps the priority when it already fits, and never changes a star', () => {
    const a = task('a', { priority: 'high' });
    const b = task('b', { priority: 'high' });
    expect(planTaskArrange([b, a], 'b')).toEqual([
      { id: 'b', sortOrder: 1 },
      { id: 'a', sortOrder: 2 },
    ]);
    const s1 = task('s1', { isTopThree: true, priority: 'very_high' });
    const s2 = task('s2', { isTopThree: true, priority: 'high' });
    const stars = arrange([s2, s1], 's2');
    expect(stars.map((t) => t.priority)).toEqual(['high', 'very_high']);
    expect(dayIds(stars)).toEqual(['s2', 's1']);
  });

  it('makes a starred task at least High and puts it after the other stars', () => {
    expect(starredPriority('low')).toBe('high');
    expect(starredPriority('very_high')).toBe('very_high');
    const stars = [
      task('s1', { isTopThree: true, sortOrder: 1 }),
      task('s2', { isTopThree: true, sortOrder: 2 }),
    ];
    expect(starPlace([...stars, task('new')], task('new'))).toBe(3);
  });
});

describe('calendar shows top priority only (ADR-083)', () => {
  it('keeps High, Urgent, starred and imported items, and counts what it hides', () => {
    const tasks = [
      task('high', { priority: 'high' }),
      task('medium'),
      task('starred-medium', { isTopThree: true }),
      task('done-high', { priority: 'high', status: 'done' }),
    ];
    const blocks = [
      block('breakfast'),
      block('nap', { priority: 'low' }),
      block('class', { priority: 'medium', source: 'ics_import' }),
      block('other-day', { planDate: '2027-01-03' }),
    ];
    const day = calendarDay(tasks, blocks, DAY);
    expect(day.blocks.map((b) => b.id)).toEqual(['breakfast', 'class']);
    expect(day.tasks.map((t) => t.id)).toEqual(['high', 'starred-medium']);
    expect(day.hiddenCount).toBe(2);
  });

  it('shows a block and its task once', () => {
    const day = calendarDay(
      [task('t1', { priority: 'high' })],
      [block('b1', { taskId: 't1' })],
      DAY
    );
    expect(day.blocks).toHaveLength(1);
    expect(day.tasks).toHaveLength(0);
  });
});

describe('block and task copy rules (ADR-083)', () => {
  it('makes a task from a block', () => {
    expect(taskFromBlock(block('Cook Breakfast', { category: 'Chores' }), NOW)).toMatchObject({
      title: 'Cook Breakfast',
      category: 'Chores',
      priority: 'high',
      status: 'not_started',
      scheduledDate: DAY,
      estimatedMinutes: 120,
    });
  });

  it('copies only what changed, so a differently named block keeps its name', () => {
    const t = task('t1', { title: 'Capstone' });
    const b = block('b1', { taskId: 't1', title: 'Write chapter 2' });
    expect(blockPatchFromTask(t, { ...t, priority: 'high' }, b)).toEqual({
      priority: 'high',
      color: '#B85D43',
    });
    expect(taskPatchFromBlock(b, { ...b, startMinute: 330, endMinute: 450 }, [], NOW)).toEqual({});
  });

  it('finishes a task split over two blocks only when both are done', () => {
    const b = block('b1', { taskId: 't1' });
    const done = { ...b, isCompleted: true };
    expect(taskPatchFromBlock(b, done, [{ isCompleted: false }], NOW)).toEqual({});
    expect(taskPatchFromBlock(b, done, [{ isCompleted: true }], NOW).status).toBe('done');
  });

  it('moves an unfinished block with its task, and leaves it for Inbox', () => {
    const t = task('t1');
    const b = block('b1', { taskId: 't1' });
    expect(blockPatchFromTask(t, { ...t, scheduledDate: '2027-01-05' }, b)).toEqual({
      planDate: '2027-01-05',
    });
    expect(blockPatchFromTask(t, { ...t, scheduledDate: null }, b)).toEqual({});
  });
});
