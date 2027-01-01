import { resolveExpenseCategory } from '../../api';
import { expenseColor } from '@chestlist/domain/categoryHues';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';

/** The category an expense belongs to, matched by id first and then by its saved name. */
export const categoryOf = (e: Expense, categories: ExpenseCategory[]) =>
  categories.find(
    (c) =>
      (e.categoryId && c.id === e.categoryId) ||
      c.label.toLowerCase() === e.category.toLowerCase() ||
      c.key.toLowerCase() === e.category.toLowerCase()
  ) || resolveExpenseCategory(e.category, e.categoryId);

export interface CategoryTotal {
  id: string;
  label: string;
  icon: string;
  color: string;
  amountCentavos: number;
}

/** Spending per category, largest first. */
export function totalsByCategory(
  expenses: Expense[],
  categories: ExpenseCategory[]
): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const e of expenses) {
    const cat = categoryOf(e, categories);
    const prev = map.get(cat.id);
    if (prev) prev.amountCentavos += e.amountCentavos;
    else
      map.set(cat.id, {
        id: cat.id,
        label: cat.label,
        icon: cat.icon || '📦',
        color: expenseColor(cat.label, cat.color),
        amountCentavos: e.amountCentavos,
      });
  }
  return [...map.values()].sort((a, b) => b.amountCentavos - a.amountCentavos);
}
