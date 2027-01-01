/**
 * Keeps a task and its time plan blocks in step (ADR-083). The linked side is saved first: if it
 * fails, the edited side is untouched and the same request can simply be sent again.
 */
import {
  blockPatchFromTask,
  taskFromBlock,
  taskPatchFromBlock,
} from '@chestlist/domain/taskBlocks';
import type { PlannerTask, TimeBlock } from '@chestlist/domain/types';
import type { LifeStore } from './lifeStore.ts';

type TaskPatch = Parameters<LifeStore['updateTask']>[2];
type BlockPatch = Parameters<LifeStore['updateTimeBlock']>[2];

const isEmpty = (patch: object) => Object.keys(patch).length === 0;

/** Adds the block's task and links it. The task is removed again if the block cannot be saved. */
async function withNewTask(
  store: LifeStore,
  userId: string,
  block: Omit<TimeBlock, 'id'>,
  saveBlock: (taskId: string) => Promise<TimeBlock | null>
): Promise<TimeBlock | null> {
  const task = await store.createTask(userId, taskFromBlock(block, new Date().toISOString()));
  let saved: TimeBlock | null = null;
  try {
    saved = await saveBlock(task.id);
    return saved;
  } finally {
    if (!saved) await store.deleteTask(userId, task.id).catch(() => false);
  }
}

export async function createBlockWithTask(
  store: LifeStore,
  userId: string,
  input: Omit<TimeBlock, 'id'>
): Promise<TimeBlock> {
  const block = await withNewTask(store, userId, input, (taskId) =>
    store.createTimeBlock(userId, { ...input, taskId })
  );
  if (!block) throw new Error('Time block was not saved.');
  return block;
}

/** Lists an existing block as a task. A block that already has a live task is left alone. */
export async function addBlockToTasks(
  store: LifeStore,
  userId: string,
  blockId: string
): Promise<TimeBlock | null> {
  const block = await store.getTimeBlock(userId, blockId);
  if (!block) return null;
  if (block.taskId) {
    const tasks = await store.listTasks(userId);
    if (tasks.some((t) => t.id === block.taskId)) return block;
  }
  return withNewTask(store, userId, block, (taskId) =>
    store.updateTimeBlock(userId, blockId, { taskId })
  );
}

export async function updateBlockAndTask(
  store: LifeStore,
  userId: string,
  blockId: string,
  patch: BlockPatch
): Promise<TimeBlock | null> {
  const before = await store.getTimeBlock(userId, blockId);
  if (!before) return null;
  if (before.taskId && patch.taskId === undefined) {
    const siblings = (await store.listTaskBlocks(userId, before.taskId)).filter(
      (b) => b.id !== blockId
    );
    const taskPatch = taskPatchFromBlock(
      before,
      { ...before, ...patch },
      siblings,
      new Date().toISOString()
    );
    if (!isEmpty(taskPatch)) await store.updateTask(userId, before.taskId, taskPatch);
  }
  return store.updateTimeBlock(userId, blockId, patch);
}

export async function updateTaskAndBlocks(
  store: LifeStore,
  userId: string,
  taskId: string,
  patch: TaskPatch
): Promise<PlannerTask | null> {
  const blocks = await store.listTaskBlocks(userId, taskId);
  if (blocks.length > 0) {
    const before = (await store.listTasks(userId)).find((t) => t.id === taskId);
    if (!before) return null;
    const after = { ...before, ...patch };
    for (const block of blocks) {
      const blockPatch = blockPatchFromTask(before, after, block);
      if (!isEmpty(blockPatch)) await store.updateTimeBlock(userId, block.id, blockPatch);
    }
  }
  return store.updateTask(userId, taskId, patch);
}

/** Deleting a task keeps its blocks on the time plan, unlinked. */
export async function deleteTaskKeepBlocks(
  store: LifeStore,
  userId: string,
  taskId: string
): Promise<boolean> {
  const deleted = await store.deleteTask(userId, taskId);
  if (deleted) {
    for (const block of await store.listTaskBlocks(userId, taskId)) {
      await store.updateTimeBlock(userId, block.id, { taskId: null });
    }
  }
  return deleted;
}
