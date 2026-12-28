import React from 'react';
import { motion } from 'motion/react';
import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Icon3D, TactileReceipt } from '../ui';
import { formatPHP } from '@chestlist/domain/money';
import { BUDGET_PACE_LABEL, budgetPace, evenPaceCentavos } from '@chestlist/domain/budget';
import { manilaDayNumber } from '@chestlist/domain/dates';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';
import { useCountUp } from '../../hooks/useCountUp';
import { springSoft } from '../../lib/motion';
import { cn } from '../../lib/cn';
import { PhoneFold } from '../ui/PhoneFold';
import { SpendingWeek } from './SpendingWeek';
import { totalsByCategory } from './expenseCategory';

export interface BudgetHeroProps {
  weekRangeLabel: string;
  weeklyBudgetCentavos: number;
  spentCentavos: number;
  leftCentavos: number;
  isOver: boolean;
  overCentavos: number;
  spentPercent: number;
  barPercent: number;
  safePerDayCentavos: number;
  daysLeft: number;
  expenses: Expense[];
  categories: ExpenseCategory[];
  today: string;
}

const shortDay = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' });

/**
 * Budget hero (ADR-079): what is left, the allowance as one ribbon in category colours with the
 * even-pace mark, and the week day by day. The receipt prints beside it (ADR-052).
 */
export const BudgetHero: React.FC<BudgetHeroProps> = ({
  weekRangeLabel,
  weeklyBudgetCentavos,
  spentCentavos,
  leftCentavos,
  isOver,
  overCentavos,
  spentPercent,
  barPercent,
  safePerDayCentavos,
  daysLeft,
  expenses,
  categories,
  today,
}) => {
  const hasBudget = weeklyBudgetCentavos > 0;
  const headline = isOver ? overCentavos : hasBudget ? leftCentavos : spentCentavos;
  const shown = useCountUp(headline);
  const latest = [...expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const dayNumber = manilaDayNumber(today);
  const pace = budgetPace(weeklyBudgetCentavos, spentCentavos, dayNumber);
  const PaceIcon =
    pace === 'over' ? AlertOctagon : pace === 'on-pace' ? CheckCircle2 : AlertTriangle;
  const paceCentavos = evenPaceCentavos(weeklyBudgetCentavos, dayNumber);
  const pacePercent = (dayNumber / 7) * 100;
  const totals = totalsByCategory(expenses, categories);

  return (
    <div className="grid gap-5 max-sm:contents lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-7">
      <section aria-label="Weekly budget summary" className="chest-panel-lead relative p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-bold text-[var(--c-muted)]">
                {isOver ? 'Over your allowance' : hasBudget ? 'Left this week' : 'Spent this week'}
              </span>
              {pace !== 'none' && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold',
                    pace === 'over'
                      ? 'bg-[var(--c-alert-soft)] text-[var(--c-alert)]'
                      : pace === 'on-pace'
                        ? 'bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)]'
                        : 'bg-[var(--c-warning-soft)] text-[var(--c-sticky-muted)]'
                  )}
                >
                  <PaceIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {BUDGET_PACE_LABEL[pace]}
                </span>
              )}
            </div>
            <p
              className={cn(
                'mt-1.5 text-[46px] font-extrabold leading-none tracking-[-0.035em] tabular sm:text-[60px]',
                isOver ? 'text-[var(--c-alert)]' : 'text-[var(--c-tertiary)]'
              )}
            >
              {formatPHP(Math.round(shown))}
            </p>
            <p className="mt-3 text-[15px] font-semibold text-[var(--c-muted)] tabular">
              {!hasBudget ? (
                'Set a weekly allowance to see what is safe to spend each day.'
              ) : isOver ? (
                <>
                  You spent {formatPHP(spentCentavos)} of {formatPHP(weeklyBudgetCentavos)}. It
                  resets on Monday.
                </>
              ) : (
                <>
                  <strong className="font-extrabold text-[var(--c-tertiary)]">
                    {formatPHP(safePerDayCentavos)} a day
                  </strong>{' '}
                  {daysLeft === 1 ? 'for today, the last day.' : `for the next ${daysLeft} days.`}
                </>
              )}
            </p>
          </div>
          <motion.span
            className="shrink-0"
            initial={{ rotate: -8, scale: 0.8, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.15 }}
          >
            <Icon3D name="purse" size={72} className="max-sm:h-14 max-sm:w-14" />
          </motion.span>
        </div>

        {/* The allowance itself: what is gone, by category, and where an even week would be by tonight */}
        {hasBudget && (
          <div className="mt-6">
            <div className="relative pb-6">
              <div
                role="progressbar"
                aria-label="Weekly budget used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={barPercent}
                className="chest-meter !h-6 !rounded-[10px]"
              >
                <div
                  className="chest-meter__fill chest-fill-in flex gap-[2px] !rounded-none"
                  style={{ width: `${barPercent}%` }}
                >
                  {totals.map((c) => (
                    <span
                      key={c.id}
                      className="h-full"
                      style={{ flexGrow: c.amountCentavos, backgroundColor: c.color }}
                    />
                  ))}
                </div>
              </div>
              <span
                aria-hidden="true"
                className="absolute -top-1 h-8 w-[2px] rounded-full bg-[var(--c-tertiary)]"
                style={{ left: `calc(${pacePercent}% - 1px)` }}
              />
              <span
                className={cn(
                  'absolute bottom-0 whitespace-nowrap text-[12px] font-bold text-[var(--c-muted)] tabular',
                  pacePercent < 22
                    ? ''
                    : pacePercent > 78
                      ? '-translate-x-full'
                      : '-translate-x-1/2'
                )}
                style={{ left: `${pacePercent}%` }}
              >
                Even pace by tonight: {formatPHP(Math.round(paceCentavos / 100) * 100)}
              </span>
            </div>
            <p className="mt-1 flex justify-between gap-3 text-[13px] font-semibold text-[var(--c-muted)] tabular">
              <span>
                Spent {formatPHP(spentCentavos)} ({spentPercent}%)
              </span>
              <span>of {formatPHP(weeklyBudgetCentavos)}</span>
            </p>
          </div>
        )}

        <div className="mt-5 border-t border-[var(--c-border)] pt-5">
          <SpendingWeek
            expenses={expenses}
            categories={categories}
            weeklyBudgetCentavos={weeklyBudgetCentavos}
            today={today}
          />
        </div>
      </section>

      {/* Receipt printing out of a slot */}
      <PhoneFold label="This week’s receipt" kind="more" className="max-sm:order-1">
        <section aria-labelledby="receipt-heading" className="relative">
          <div
            aria-hidden="true"
            className="relative z-10 mx-auto h-5 w-[92%] rounded-full bg-[var(--sk-slot)]"
            style={{ boxShadow: 'var(--sk-btn-shadow)' }}
          >
            <span className="absolute inset-x-6 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--c-canvas)]/30" />
          </div>
          <div className="-mt-2.5 overflow-hidden px-[6%]">
            <motion.div
              initial={{ y: '-100%' }}
              animate={{ y: 0 }}
              transition={{ ...springSoft, stiffness: 90, damping: 20, delay: 0.25 }}
            >
              <TactileReceipt className="pt-6 font-mono text-[12px] text-[var(--c-tertiary)]">
                <h2
                  id="receipt-heading"
                  className="text-center text-[13px] font-extrabold tracking-[0.12em]"
                >
                  THIS WEEK
                </h2>
                <p className="text-center text-[11px] text-[var(--c-muted)]">{weekRangeLabel}</p>
                <div className="my-3 border-t border-dashed border-[var(--c-border-strong)]" />
                {latest.length === 0 ? (
                  <p className="py-4 text-center text-[var(--c-muted)]">
                    No expenses yet. Nice and calm.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {latest.map((e, i) => (
                      <motion.li
                        key={e.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.6 + i * 0.08 }}
                        className="flex items-baseline justify-between gap-3"
                      >
                        <span className="min-w-0 truncate">
                          <span className="text-[var(--c-muted)]">{shortDay(e.date)} </span>
                          {e.title}
                        </span>
                        <span className="shrink-0 tabular">{formatPHP(e.amountCentavos)}</span>
                      </motion.li>
                    ))}
                  </ul>
                )}
                {expenses.length > latest.length && (
                  <p className="mt-1.5 text-[var(--c-muted)]">
                    + {expenses.length - latest.length} more
                  </p>
                )}
                <div className="my-3 border-t border-dashed border-[var(--c-border-strong)]" />
                <p className="flex justify-between text-[14px] font-extrabold">
                  <span>TOTAL</span>
                  <span className="tabular">{formatPHP(spentCentavos)}</span>
                </p>
                {hasBudget && (
                  <p className="flex justify-between text-[var(--c-muted)]">
                    <span>{isOver ? 'OVER' : 'LEFT'}</span>
                    <span className="tabular">
                      {formatPHP(isOver ? overCentavos : leftCentavos)}
                    </span>
                  </p>
                )}
              </TactileReceipt>
            </motion.div>
          </div>
        </section>
      </PhoneFold>
    </div>
  );
};
