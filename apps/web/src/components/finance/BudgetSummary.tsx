import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatPHP } from '@chestlist/domain/money';
import { BUDGET_PACE_LABEL, budgetPace, evenPaceCentavos } from '@chestlist/domain/budget';
import { manilaDayNumber } from '@chestlist/domain/dates';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';
import { useCountUp } from '../../hooks/useCountUp';
import { cn } from '../../lib/cn';
import { PhoneFold } from '../ui/PhoneFold';
import { SpendingWeek } from './SpendingWeek';

export interface BudgetSummaryProps {
  title: string;
  actions?: React.ReactNode;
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

/** What is left this week, the pace gauge with a brass pin on today, and the week in enamel bars (ADR-082). */
export const BudgetSummary: React.FC<BudgetSummaryProps> = ({
  title,
  actions,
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

  const filled = Math.min(100, Math.max(0, spentPercent));
  const todayAt = ((dayNumber - 0.5) / 7) * 100;

  return (
    <section
      aria-label="Weekly budget summary"
      className="chest-panel-lead grid gap-x-10 gap-y-6 p-[18px] sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="chest-section-title">{title}</h2>
          <div className="-mx-2 flex flex-wrap">{actions}</div>
        </div>
        <p
          className={cn(
            'mt-4 text-[46px] font-semibold leading-none tracking-[-0.035em] tabular sm:text-[60px]',
            isOver ? 'text-[var(--c-alert)]' : 'text-[var(--c-tertiary)]'
          )}
        >
          {formatPHP(Math.round(shown))}
        </p>
        <p className="mt-3 text-[15px] leading-loose text-[var(--c-tertiary)] tabular">
          {!hasBudget ? (
            'spent this week. Set an allowance to see what is safe to spend each day.'
          ) : isOver ? (
            <>
              over your {formatPHP(weeklyBudgetCentavos)} allowance.{' '}
              <span className="at-note" data-tone="alert">
                It starts fresh on Monday.
              </span>
            </>
          ) : (
            <>
              left of {formatPHP(weeklyBudgetCentavos)}.{' '}
              <span className="at-note">
                {formatPHP(safePerDayCentavos)}{' '}
                {daysLeft === 1 ? 'for today, the last day' : 'a day until Sunday'}
              </span>
            </>
          )}
        </p>
        {hasBudget && (
          <div className="mt-auto pt-6">
            <div
              className="at-gauge"
              role="progressbar"
              aria-label="Weekly allowance spent"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={filled}
              aria-valuetext={`${formatPHP(spentCentavos)} of ${formatPHP(weeklyBudgetCentavos)} spent`}
            >
              {filled > 0 && (
                <div
                  className="at-gauge__fill sk-enamel chest-fill-in"
                  style={
                    {
                      width: `${filled}%`,
                      '--enamel': isOver ? 'var(--c-alert)' : 'var(--c-primary)',
                    } as React.CSSProperties
                  }
                />
              )}
              <span className="at-pin" style={{ left: `${todayAt}%` }} aria-hidden="true" />
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-[var(--c-muted)] tabular">
              {pace !== 'none' && (
                <span
                  className="at-badge"
                  data-tone={pace === 'over' ? 'alert' : pace === 'on-pace' ? 'good' : undefined}
                >
                  <PaceIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {BUDGET_PACE_LABEL[pace]}
                </span>
              )}
              <span>
                {formatPHP(spentCentavos)} spent ({spentPercent}%)
              </span>
              <span>An even week would be at {formatPHP(even)} tonight</span>
            </p>
          </div>
        )}
      </div>
      <PhoneFold label="Spending by day" kind="more">
        <SpendingWeek
          expenses={expenses}
          categories={categories}
          weeklyBudgetCentavos={weeklyBudgetCentavos}
          today={today}
        />
      </PhoneFold>
    </section>
  );
};
