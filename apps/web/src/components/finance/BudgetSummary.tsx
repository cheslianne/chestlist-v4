import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatPHP } from '@chestlist/domain/money';
import { BUDGET_PACE_LABEL, budgetPace, evenPaceCentavos } from '@chestlist/domain/budget';
import { manilaDayNumber } from '@chestlist/domain/dates';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';
import { useCountUp } from '../../hooks/useCountUp';
import { cn } from '../../lib/cn';
import { SpendingWeek } from './SpendingWeek';

export interface BudgetSummaryProps {
  weeklyBudgetCentavos: number;
  spentCentavos: number;
  leftCentavos: number;
  isOver: boolean;
  overCentavos: number;
  spentPercent: number;
  safePerDayCentavos: number;
  daysLeft: number;
  expenses: Expense[];
  categories: ExpenseCategory[];
  today: string;
}

/** What is left this week, written straight on the page, then the week in coloring pencil (ADR-081). */
export const BudgetSummary: React.FC<BudgetSummaryProps> = ({
  weeklyBudgetCentavos,
  spentCentavos,
  leftCentavos,
  isOver,
  overCentavos,
  spentPercent,
  safePerDayCentavos,
  daysLeft,
  expenses,
  categories,
  today,
}) => {
  const hasBudget = weeklyBudgetCentavos > 0;
  const shown = useCountUp(isOver ? overCentavos : hasBudget ? leftCentavos : spentCentavos);
  const dayNumber = manilaDayNumber(today);
  const pace = budgetPace(weeklyBudgetCentavos, spentCentavos, dayNumber);
  const PaceIcon =
    pace === 'over' ? AlertOctagon : pace === 'on-pace' ? CheckCircle2 : AlertTriangle;
  const even = Math.round(evenPaceCentavos(weeklyBudgetCentavos, dayNumber) / 100) * 100;

  return (
    <section aria-label="Weekly budget summary">
      <p
        className={cn(
          'font-display text-[52px] font-medium leading-none tracking-[-0.03em] tabular sm:text-[68px]',
          isOver ? 'text-[var(--c-alert)]' : 'text-[var(--c-tertiary)]'
        )}
      >
        {formatPHP(Math.round(shown))}
      </p>
      <p className="mt-3 text-[16px] font-medium leading-relaxed text-[var(--c-tertiary)] tabular">
        {!hasBudget ? (
          'spent this week. Set an allowance to see what is safe to spend each day.'
        ) : isOver ? (
          <>
            over your {formatPHP(weeklyBudgetCentavos)} allowance.{' '}
            <span className="nb-mark font-semibold">It starts fresh on Monday.</span>
          </>
        ) : (
          <>
            left of {formatPHP(weeklyBudgetCentavos)}.{' '}
            <span className="nb-mark font-semibold">
              {formatPHP(safePerDayCentavos)}{' '}
              {daysLeft === 1 ? 'for today, the last day' : 'a day until Sunday'}
            </span>
          </>
        )}
      </p>
      {hasBudget && (
        <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium text-[var(--c-muted)] tabular">
          {pace !== 'none' && (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 font-semibold',
                pace === 'over'
                  ? 'text-[var(--c-alert)]'
                  : pace === 'on-pace'
                    ? 'text-[var(--c-secondary-ink)]'
                    : 'text-[var(--c-tertiary)]'
              )}
            >
              <PaceIcon className="h-4 w-4" aria-hidden="true" />
              {BUDGET_PACE_LABEL[pace]}
            </span>
          )}
          <span>
            {formatPHP(spentCentavos)} spent ({spentPercent}%)
          </span>
          <span>An even week would be at {formatPHP(even)} tonight</span>
        </p>
      )}
      <div className="mt-7">
        <SpendingWeek
          expenses={expenses}
          categories={categories}
          weeklyBudgetCentavos={weeklyBudgetCentavos}
          today={today}
        />
      </div>
    </section>
  );
};
