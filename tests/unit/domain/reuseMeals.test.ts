import { describe, expect, it } from 'vitest';
import { buildMealWeek, mealsToCopy, usualMeals } from '@chestlist/domain/meals';
import type { Expense, MealSlot, PlannedMeal } from '@chestlist/domain/types';

const plan = (date: string, slot: MealSlot, title: string): PlannedMeal => ({
  id: `${date}-${slot}`,
  date,
  slot,
  title,
});
const food = (date: string, subcategoryLabel: string, title: string) =>
  ({ date, subcategoryLabel, title, amountCentavos: 5000, createdAt: 1 }) as Expense;

describe('reusing meals (ADR-089)', () => {
  it('fills only empty boxes from today on, planned first and then eaten', () => {
    const expenses = [
      food('2026-12-24', 'Lunch', 'Adobo'), // Thursday last week, eaten
      food('2026-12-25', 'Lunch', 'Sinigang'),
      food('2027-01-01', 'Lunch', 'Jollibee'), // Friday this week, already eaten
    ];
    const last = buildMealWeek(
      '2026-12-21',
      [
        plan('2026-12-21', 'dinner', 'Tapsilog'), // Monday: already past
        plan('2026-12-24', 'dinner', 'Pancit'), // Thursday: box taken
        plan('2026-12-27', 'breakfast', 'Oatmeal'),
      ],
      expenses
    );
    const current = buildMealWeek(
      '2026-12-28',
      [plan('2026-12-31', 'dinner', 'Media noche')],
      expenses
    );
    expect(mealsToCopy(last, current, '2026-12-31')).toEqual([
      { date: '2026-12-31', slot: 'lunch', title: 'Adobo' },
      { date: '2027-01-03', slot: 'breakfast', title: 'Oatmeal' },
    ]);
  });

  it('lists the most eaten meals of that slot, newest first on a tie', () => {
    const expenses = [
      food('2026-12-01', 'Lunch', 'Adobo'),
      food('2026-12-05', 'Lunch', 'adobo'),
      food('2026-12-02', 'Lunch', 'Pancit'),
      food('2026-12-09', 'Lunch', 'Sisig'),
      food('2026-12-09', 'Dinner', 'Tapsilog'),
    ];
    expect(usualMeals('lunch', expenses)).toEqual(['adobo', 'Sisig', 'Pancit']);
    expect(usualMeals('lunch', expenses, 1)).toEqual(['adobo']);
    expect(usualMeals('merienda', expenses)).toEqual([]);
  });
});
