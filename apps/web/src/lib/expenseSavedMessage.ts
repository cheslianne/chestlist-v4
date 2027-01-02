import { formatPHP } from '@chestlist/domain/money';
import type { Expense } from '@chestlist/domain/types';

/** What was just saved, so a wrong category or account is noticed right away. */
export function expenseSavedMessage(
  expense: Pick<Expense, 'title' | 'amountCentavos' | 'category' | 'account'>,
  { discrete, isThisWeek }: { discrete: boolean; isThisWeek: boolean }
): string {
  const title =
    expense.title.length > 40 ? `${expense.title.slice(0, 39).trimEnd()}…` : expense.title;
  const saved = [
    title,
    formatPHP(expense.amountCentavos, { discrete }),
    expense.category,
    expense.account,
  ]
    .filter(Boolean)
    .join(', ');
  return isThisWeek ? `Added ${saved}` : `Added ${saved}. It is in its own week, under Past weeks.`;
}
