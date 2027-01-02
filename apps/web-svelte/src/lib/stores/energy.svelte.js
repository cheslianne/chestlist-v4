import { starredPriority } from '@chestlist/domain/taskList';
import { PRIORITY_META } from '@chestlist/domain/planner';
import { checkinYear, energyLog, huawei, intervals } from '../api/energy.js';
import { planner } from '../api/planner.js';
import { clock } from './clock.svelte.js';
import { plannerDay } from './planner.svelte.js';
import { Resource } from './resource.svelte.js';
import { energy } from './year.svelte.js';

export const movement = new Resource(huawei.movement);
export const huaweiStatus = new Resource(huawei.status);
export const intervalsStatus = new Resource(intervals.status);
export const trackerYear = new Resource(checkinYear);

/** Steps, sleep and workouts show on several cards, so they are read again together. */
export const refreshEnergy = () =>
  Promise.all([energy.refresh(), movement.refresh(), trackerYear.refresh()]);

export async function saveEnergyDay(date, fields) {
  await energyLog.saveDay(date, fields);
  await refreshEnergy();
}

/**
 * Brings in new watch data without being asked. It never shows an error: the person did not press
 * anything, and the buttons under "Watch sync" say what is wrong. Returns whether something changed.
 */
export async function syncWatch() {
  let changed = 0;
  try {
    const answer = await intervals.sync({ auto: true });
    changed += (answer?.daysUpdated ?? 0) + (answer?.workoutsAdded ?? 0);
  } catch {
    // Intervals.icu is optional.
  }
  try {
    const status = await huawei.status();
    if (status.oauthConfigured && status.status === 'connected') {
      const answer = await huawei.sync({ date: clock.today, days: 7, auto: true });
      changed += (answer?.syncedDates?.length ?? 0) + (answer?.activitiesSynced ?? 0);
    }
  } catch {
    // Huawei Health is optional.
  }
  if (changed > 0) await refreshEnergy();
  return changed > 0;
}

/** Stars the suggested tasks and adds the suggested blocks. A task that is gone is skipped. */
export async function applyDayPlan(plan) {
  const tasks = plannerDay.data?.tasks ?? [];
  await Promise.allSettled(
    plan.suggestedTop3TaskIds.map((id) => {
      const task = tasks.find((t) => t.id === id);
      return planner.updateTask(id, {
        isTopThree: true,
        scheduledDate: plan.date,
        ...(task && { priority: starredPriority(task.priority) }),
      });
    })
  );
  for (const block of plan.suggestedBlocks) {
    await planner.createBlock({
      planDate: plan.date,
      taskId: block.taskId ?? null,
      title: block.title,
      lifeArea: null,
      priority: block.priority,
      startMinute: block.startMinute,
      endMinute: block.endMinute,
      color: PRIORITY_META[block.priority].dotColor,
      source: 'ai_plan',
      isCompleted: false,
    });
  }
  await plannerDay.refresh();
}
