import React from 'react';
import { motion } from 'motion/react';
import { formatPHP } from '@chestlist/domain/money';
import type { Expense } from '@chestlist/domain/types';
import { springSoft } from '../../lib/motion';
import { TactileReceipt } from '../ui';

const shortDay = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' });

/** The week as a shop receipt, printed out of a slot when the page opens (ADR-052). */
export const WeekReceipt: React.FC<{
  expenses: Expense[];
  weekRangeLabel: string;
  spentCentavos: number;
  weeklyBudgetCentavos: number;
  leftCentavos: number;
  isOver: boolean;
  overCentavos: number;
}> = ({
  expenses,
  weekRangeLabel,
  spentCentavos,
  weeklyBudgetCentavos,
  leftCentavos,
  isOver,
  overCentavos,
}) => {
  const hasBudget = weeklyBudgetCentavos > 0;
  const latest = [...expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  return (
    <section aria-labelledby="receipt-heading" className="relative mx-auto max-w-[340px]">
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
            <h3
              id="receipt-heading"
              className="text-center text-[13px] font-extrabold tracking-[0.12em]"
            >
              THIS WEEK
            </h3>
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
                <span className="tabular">{formatPHP(isOver ? overCentavos : leftCentavos)}</span>
              </p>
            )}
          </TactileReceipt>
        </motion.div>
      </div>
    </section>
  );
};
