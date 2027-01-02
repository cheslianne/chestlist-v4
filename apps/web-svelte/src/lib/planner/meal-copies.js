import { buildMealWeek, mealsToCopy } from '@chestlist/domain/meals';
import { addCalendarDays } from '@chestlist/domain/dates';

const AT_ONCE = 5;

/** Last week's meals that would fill an empty box from today on (ADR-089). */
export const copyableMeals = ({ weekStart, thisWeek, lastWeek, expenses, today }) =>
  mealsToCopy(
    buildMealWeek(addCalendarDays(weekStart, -7), lastWeek, expenses),
    buildMealWeek(weekStart, thisWeek, expenses),
    today
  );

/** Saves meals a few at a time. Returns the ones that were saved. */
export async function saveMeals(meals, plan) {
  const saved = [];
  for (let at = 0; at < meals.length; at += AT_ONCE) {
    const batch = meals.slice(at, at + AT_ONCE);
    const results = await Promise.allSettled(batch.map((m) => plan(m.date, m.slot, m.title)));
    saved.push(...batch.filter((_, i) => results[i].status === 'fulfilled'));
  }
  return saved;
}
