import {
  TOP_THREE_LIMIT,
  canStarTask,
  isTopPriority,
  splitTaskList,
  starPlace,
  starredPriority,
  taskDay,
} from '@chestlist/domain/taskList';
import { planFirstThing } from '@chestlist/domain/dayNotes';
import { addCalendarDays, friendlyDate } from '@chestlist/domain/dates';
import { isHabitDueOn } from '@chestlist/domain/habits';
import { PRIORITY_META } from '@chestlist/domain/planner';
import { meals as mealsApi, planner as api, routines as routinesApi } from '../api/planner.js';
import { awardStars } from '../api/companion.js';
import { habits as habitsApi } from '../api/habits.js';
import { changedFields } from '../planner/choices.js';
import { showToast } from '../state/toast.svelte.js';
import { act } from './act.js';
import { clock } from './clock.svelte.js';
import { Resource } from './resource.svelte.js';

/** The day being looked at. It follows today until another day is picked. */
class SelectedDay {
  #picked = $state(null);
  date = $derived(this.#picked ?? clock.today);
  isToday = $derived(this.date === clock.today);
  pick = (date) => (this.#picked = date === clock.today ? null : date);
  /** Back to following today. */
  follow = () => (this.#picked = null);
}
export const day = new SelectedDay();

/** One day: its plan, blocks, tasks, projects and calendar. Overview and Planner share it. */
export const plannerDay = new Resource(api.day);
export const activityCategories = new Resource(api.categories);
export const routines = new Resource(routinesApi.list);
export const mealWeek = new Resource(mealsApi.week);
/** The week before, to copy meals from. */
export const lastMealWeek = new Resource(mealsApi.week);
/** The key is 'YYYY-MM'. */
const readHabits = (month) => habitsApi.month(Number(month.slice(0, 4)), Number(month.slice(5, 7)));
export const habitMonth = new Resource(readHabits);
/** The other month of a week that crosses two. */
export const nextToHabitMonth = new Resource(readHabits);

const refreshPlanner = () => plannerDay.refresh();

const allTasks = () => plannerDay.data?.tasks ?? [];

const patchTask = (id, fields) =>
  plannerDay.patch((data) => ({
    ...data,
    tasks: data.tasks.map((task) => (task.id === id ? { ...task, ...fields } : task)),
  }));

export async function addTask({ isTopThree = false, scheduledDate, priority = 'medium', ...task }) {
  const canStar =
    isTopThree &&
    canStarTask(allTasks(), { id: '', isTopThree: false, scheduledDate, dueDate: scheduledDate });
  await api.createTask({
    ...task,
    scheduledDate,
    dueDate: scheduledDate,
    isTopThree: canStar,
    priority: canStar ? starredPriority(priority) : priority,
  });
  await refreshPlanner();
  showToast(
    isTopThree && !canStar
      ? `Task added. You already have ${TOP_THREE_LIMIT} stars that day, so it has none.`
      : 'Task added to your plan.'
  );
}

/** The tick shows at once; the server's answer follows. */
export async function toggleTask(task) {
  const status = task.status === 'done' ? 'not_started' : 'done';
  patchTask(task.id, { status });
  await act(() => api.updateTask(task.id, { status }));
  await refreshPlanner();
}

export async function toggleStar(task) {
  const tasks = allTasks();
  const priority = starredPriority(task.priority);
  if (!canStarTask(tasks, task)) {
    // A 4th star: the task becomes High and waits right below the starred ones (ADR-083).
    if (!isTopPriority(task)) await act(() => api.updateTask(task.id, { priority }));
    await refreshPlanner();
    showToast(
      `You already have ${TOP_THREE_LIMIT} stars, so this one is High priority, right after them.`
    );
    return;
  }
  await act(() =>
    api.updateTask(
      task.id,
      task.isTopThree
        ? { isTopThree: false }
        : { isTopThree: true, priority, sortOrder: starPlace(tasks, task) }
    )
  );
  await refreshPlanner();
}

/** Only what was changed is sent, so a linked time block keeps the rest (ADR-083). */
export async function editTask(task, fields) {
  const isMoving = fields.scheduledDate !== undefined && fields.scheduledDate !== taskDay(task);
  const isDayFull = isMoving && !canStarTask(allTasks(), { ...task, isTopThree: false, ...fields });
  const isLowered = fields.priority !== undefined && !isTopPriority({ priority: fields.priority });
  const losesStar = task.isTopThree && (isDayFull || isLowered);
  await api.updateTask(task.id, { ...fields, ...(losesStar && { isTopThree: false }) });
  await refreshPlanner();
  if (!losesStar) showToast('Task updated.');
  else if (isDayFull) {
    showToast(`Task updated. That day already has ${TOP_THREE_LIMIT} stars, so this one has none.`);
  } else showToast('Task updated. It is no longer High, so its star is gone.');
}

let arranging = Promise.resolve();
let waitingArranges = 0;

/** The list moves at once. Saves run one after another, and the saved list is read after the last. */
export function arrangeTasks(moves) {
  for (const { id, ...fields } of moves) patchTask(id, fields);
  waitingArranges += 1;
  arranging = arranging.then(async () => {
    const isSaved = await act(() =>
      Promise.all(moves.map(({ id, ...fields }) => api.updateTask(id, fields)))
    );
    const changed = moves.find((move) => move.priority);
    if (isSaved && changed) {
      const title = allTasks().find((task) => task.id === changed.id)?.title ?? 'Task';
      showToast(`${title} is now ${PRIORITY_META[changed.priority].shortLabel}.`);
    }
    waitingArranges -= 1;
    if (waitingArranges === 0) await refreshPlanner();
  });
  return arranging;
}

export async function removeTask(task) {
  if (await act(() => api.deleteTask(task.id))) showToast('Task removed.');
  await refreshPlanner();
}

// ---- Time plan ----

/** A new block is also listed under Tasks (ADR-083). Its color comes from its category (ADR-084). */
export async function addBlock(block) {
  await api.createBlock({
    taskId: null,
    lifeArea: null,
    isCompleted: false,
    color: PRIORITY_META[block.priority].dotColor,
    addToTasks: true,
    ...block,
  });
  await refreshPlanner();
  showToast('Added to your time plan and tasks.');
}

export async function editBlock(block, fields) {
  await api.updateBlock(block.id, fields);
  await refreshPlanner();
}

export async function toggleBlock(block) {
  await act(() => api.updateBlock(block.id, { isCompleted: !block.isCompleted }));
  await refreshPlanner();
}

export async function listBlockAsTask(block) {
  if (await act(() => api.addBlockToTasks(block.id))) showToast('Added to your tasks.');
  await refreshPlanner();
}

export async function removeBlock(block) {
  await api.deleteBlock(block.id);
  await refreshPlanner();
}

// ---- Water ----

let waterTimer;

/** The glass fills at once. Quick taps are saved together, a moment after the last one. */
export function setWater(date, cups, target) {
  plannerDay.patch((data) =>
    data.date === date
      ? { ...data, dailyPlan: { ...data.dailyPlan, hydrationCups: cups, hydrationTarget: target } }
      : data
  );
  clearTimeout(waterTimer);
  waterTimer = setTimeout(
    () => act(() => api.saveDay(date, { hydrationCups: cups, hydrationTarget: target })),
    600
  );
}

export async function saveDay(date, fields) {
  await api.saveDay(date, fields);
  await refreshPlanner();
}

/** Puts "First thing tomorrow" on the next day's tasks (ADR-092). Returns what happened to it. */
export async function listFirstThing(date, before, next) {
  const nextDay = addCalendarDays(date, 1);
  const change =
    nextDay < clock.today ? { kind: 'none' } : planFirstThing(allTasks(), nextDay, before, next);
  if (change.kind === 'rename') await api.updateTask(change.taskId, { title: change.title });
  if (change.kind === 'create') {
    await api.createTask({
      title: change.title,
      priority: 'high',
      scheduledDate: nextDay,
      dueDate: nextDay,
    });
  }
  if (change.kind !== 'none') await refreshPlanner();
  return change;
}

/**
 * Saves what changed, so a win from the night check-in is kept. Returns what to tell the person;
 * a task that could not be added does not undo the saved notes.
 */
export async function saveDayNotes(date, before, next) {
  const fields = changedFields(before, next);
  await api.saveDay(date, fields);
  let message = 'Notes saved.';
  if (fields.eodTomorrowPlan !== undefined) {
    try {
      const change = await listFirstThing(date, before.eodTomorrowPlan, next.eodTomorrowPlan);
      if (change.kind === 'rename') message = 'Notes saved. The task for the next day is updated.';
      if (change.kind === 'create') {
        const when = friendlyDate(addCalendarDays(date, 1), 'short');
        message = `Notes saved. “${change.title}” is a task for ${when}.`;
      }
    } catch (error) {
      console.error('[Chestlist][first-thing]', error?.code ?? error?.name);
      message = 'Notes saved, but the task for the next day was not added. Tap Add to tasks.';
    }
  }
  await refreshPlanner();
  return message;
}

export const tasksFor = (data, date) => splitTaskList(data?.tasks ?? [], date, clock.today);

// ---- Habits ----

/** Daily habits due on a day, each with whether it was stamped. */
export function habitsDue(month, date) {
  const done = new Set(
    (month?.logs ?? []).filter((l) => l.completed && l.logDate === date).map((l) => l.habitId)
  );
  return (month?.habits ?? [])
    .filter((habit) => !habit.isArchived && habit.cadence === 'daily' && isHabitDueOn(habit, date))
    .map((habit) => ({ ...habit, isDone: done.has(habit.id) }));
}

/** Stamps a day. The first stamp of the day can earn stars for Chesty. */
export async function stampHabit(habit, date, isDone) {
  const log = {
    id: `new-${habit.id}-${date}`,
    habitId: habit.id,
    logDate: date,
    completed: isDone,
  };
  habitMonth.patch((data) => ({
    ...data,
    logs: [...data.logs.filter((l) => l.habitId !== habit.id || l.logDate !== date), log],
  }));
  const isSaved = await act(() => habitsApi.tick(habit.id, date, isDone));
  if (!date.startsWith(habitMonth.key)) await nextToHabitMonth.refresh();
  await habitMonth.refresh();
  if (isSaved && isDone && date === clock.today) {
    const stars = await awardStars('habit_bloom', date);
    if (stars) showToast(`Stamped! Chesty earned ${stars} stars.`);
  }
}
