import { addCalendarDays } from './dates';
import type { Expense, MealSlot, PlannedMeal } from './types';

export const MEAL_SLOTS: readonly MealSlot[] = [
  'breakfast',
  'lunch',
  'merienda',
  'dinner',
  'midnight_snack',
];
export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  merienda: 'Merienda',
  dinner: 'Dinner',
  midnight_snack: 'Midnight snack',
};

/**
 * A Food expense logged under Breakfast, Lunch, Merienda, Dinner or Midnight snack belongs to
 * that meal slot. Spaces, dashes and underscores in the subcategory name don't matter.
 */
export function mealSlotFromExpense(e: Pick<Expense, 'subcategoryLabel'>): MealSlot | null {
  const key = (e.subcategoryLabel ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return (MEAL_SLOTS as readonly string[]).includes(key) ? (key as MealSlot) : null;
}

export interface MealCell {
  date: string;
  slot: MealSlot;
  /** What she planned to eat, if anything. */
  planned: PlannedMeal | null;
  /** What she logged as an expense for this slot, newest first. */
  eaten: Array<{ title: string; amountCentavos: number }>;
}

/**
 * Meals week (ADR-063): 7 days × 5 slots. Planned meals come from the meal plan; eaten meals
 * come straight from her Food › meal-named expenses, so nothing is typed twice.
 */
export function buildMealWeek(
  weekStart: string,
  planned: readonly PlannedMeal[],
  expenses: readonly Expense[]
): MealCell[][] {
  return Array.from({ length: 7 }, (_, d) => {
    const date = addCalendarDays(weekStart, d);
    return MEAL_SLOTS.map((slot) => ({
      date,
      slot,
      planned: planned.find((m) => m.date === date && m.slot === slot) ?? null,
      eaten: expenses
        .filter((e) => e.date === date && mealSlotFromExpense(e) === slot)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((e) => ({ title: e.title, amountCentavos: e.amountCentavos })),
    }));
  });
}

/** Total food spent across the week's meal slots. */
export function mealWeekSpent(week: MealCell[][]): number {
  return week.flat().reduce((s, c) => s + c.eaten.reduce((t, e) => t + e.amountCentavos, 0), 0);
}

export interface MealToCopy {
  date: string;
  slot: MealSlot;
  title: string;
}

/**
 * Last week's meals moved to the same weekday of this week, planned or eaten. Only empty boxes
 * from `today` on are filled, so nothing written for this week is replaced.
 */
export function mealsToCopy(
  lastWeek: MealCell[][],
  thisWeek: MealCell[][],
  today: string
): MealToCopy[] {
  return thisWeek.flatMap((day, d) =>
    day.flatMap((cell, s) => {
      const from = lastWeek[d]?.[s];
      const title = (from?.planned?.title ?? from?.eaten[0]?.title ?? '').trim().slice(0, 80);
      if (!title || cell.date < today || cell.planned || cell.eaten.length > 0) return [];
      return [{ date: cell.date, slot: cell.slot, title }];
    })
  );
}

/** What they eat most often for a meal, from logged Food expenses. Ties go to the newest. */
export function usualMeals(slot: MealSlot, expenses: readonly Expense[], limit = 6): string[] {
  const meals = new Map<string, { title: string; count: number; last: string }>();
  for (const e of expenses) {
    const title = e.title.trim().slice(0, 80);
    if (!title || mealSlotFromExpense(e) !== slot) continue;
    const key = title.toLowerCase();
    const seen = meals.get(key);
    if (!seen) meals.set(key, { title, count: 1, last: e.date });
    else {
      seen.count += 1;
      if (e.date > seen.last) Object.assign(seen, { title, last: e.date });
    }
  }
  return [...meals.values()]
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, limit)
    .map((m) => m.title);
}
