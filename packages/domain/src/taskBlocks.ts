/**
 * One thing she plans, two views (ADR-083): a time plan block and its task in the list. These
 * rules say what one side copies from the other. Only fields that really changed are copied, so
 * a block that was named differently from its task keeps its own name. Zero I/O.
 */
import { PRIORITY_META } from './planner.ts';
import type { PlannerTask, TimeBlock } from './types.ts';

const MAX_BLOCK_TITLE = 160;

/** Block length as a task estimate, kept inside the 5 to 720 minutes a task allows. */
function blockMinutes(block: Pick<TimeBlock, 'startMinute' | 'endMinute'>): number {
  return Math.max(5, Math.min(720, block.endMinute - block.startMinute));
}

/** The task that a new time plan block adds to the list. */
export function taskFromBlock(
  block: Omit<TimeBlock, 'id'>,
  now: string
): Omit<PlannerTask, 'id' | 'createdAt' | 'sortOrder'> {
  return {
    projectId: null,
    title: block.title,
    category: block.category || 'General',
    priority: block.priority,
    status: block.isCompleted ? 'done' : 'not_started',
    wasStartedBefore: block.isCompleted,
    isTopThree: false,
    scheduledDate: block.planDate,
    dueDate: block.planDate,
    estimatedMinutes: blockMinutes(block),
    completedAt: block.isCompleted ? now : null,
    deferredFromWeek: null,
  };
}

/**
 * What a block edit changes on its task. `siblings` are the task's other blocks: a task split
 * over several blocks is done only when all of them are, and keeps its own estimate.
 */
export function taskPatchFromBlock(
  before: TimeBlock,
  after: TimeBlock,
  siblings: readonly Pick<TimeBlock, 'isCompleted'>[],
  now: string
): Partial<PlannerTask> {
  const patch: Partial<PlannerTask> = {};
  if (after.title !== before.title) patch.title = after.title;
  if (after.priority !== before.priority) patch.priority = after.priority;
  if ((after.category ?? null) !== (before.category ?? null)) {
    patch.category = after.category || 'General';
  }
  if (siblings.length === 0 && blockMinutes(after) !== blockMinutes(before)) {
    patch.estimatedMinutes = blockMinutes(after);
  }
  if (after.isCompleted !== before.isCompleted) {
    if (!after.isCompleted) {
      patch.status = 'not_started';
      patch.completedAt = null;
    } else if (siblings.every((b) => b.isCompleted)) {
      patch.status = 'done';
      patch.completedAt = now;
      patch.wasStartedBefore = true;
    }
  }
  return patch;
}

/**
 * What a task edit changes on one of its blocks. An unfinished block follows its task to a new
 * day; a task sent to Inbox leaves the block where it is.
 */
export function blockPatchFromTask(
  before: PlannerTask,
  after: PlannerTask,
  block: TimeBlock
): Partial<Omit<TimeBlock, 'id'>> {
  const patch: Partial<Omit<TimeBlock, 'id'>> = {};
  if (after.title !== before.title) patch.title = after.title.slice(0, MAX_BLOCK_TITLE);
  if (after.priority !== before.priority) {
    patch.priority = after.priority;
    patch.color = PRIORITY_META[after.priority].dotColor;
  }
  if (after.category !== before.category) patch.category = after.category;
  const done = after.status === 'done';
  if (done !== (before.status === 'done') && done !== block.isCompleted) patch.isCompleted = done;
  if (
    after.scheduledDate &&
    after.scheduledDate !== before.scheduledDate &&
    block.planDate === before.scheduledDate &&
    !block.isCompleted
  ) {
    patch.planDate = after.scheduledDate;
  }
  return patch;
}
