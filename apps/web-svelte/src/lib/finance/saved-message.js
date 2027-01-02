import { expensesInWeek } from '@chestlist/domain/budget';
import { formatPHP } from '../money.js';

/** What was just saved, so a wrong category or account is noticed right away (ADR-085). */
export function expenseSavedMessage(expense, { discrete, today }) {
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
  return expensesInWeek([expense], today).length > 0
    ? `Added ${saved}`
    : `Added ${saved}. It is in its own week, under Past weeks.`;
}
