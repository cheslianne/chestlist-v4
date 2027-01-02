import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { compareMonthSpending, shiftMonthKey } from '@chestlist/domain/budget';
import { formatPHP } from '@chestlist/domain/money';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';
import {
  CategoryMedallion,
  StitchButton,
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
} from '../ui';
import { totalsByCategory } from './expenseCategory';

const monthName = (month: string, withYear = false) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'long',
    ...(withYear && { year: 'numeric' }),
  });

const difference = (now: number, before: number, than: string) =>
  now === before
    ? `Same as ${than}`
    : `${formatPHP(Math.abs(now - before))} ${now > before ? 'more' : 'less'} than ${than}`;

interface MonthlySpendingProps {
  expenses: Expense[];
  categories: ExpenseCategory[];
  today: string;
}

/** One month by category, each bar against the month before it (ADR-088). */
export const MonthlySpending: React.FC<MonthlySpendingProps> = ({
  expenses,
  categories,
  today,
}) => {
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const firstMonth = useMemo(
    () =>
      expenses.reduce((min, e) => (e.date.slice(0, 7) < min ? e.date.slice(0, 7) : min), thisMonth),
    [expenses, thisMonth]
  );
  const m = useMemo(() => compareMonthSpending(expenses, month, today), [expenses, month, today]);
  const rows = useMemo(() => {
    const now = totalsByCategory(m.expenses, categories);
    const before = totalsByCategory(m.previousExpenses, categories);
    return [
      ...now.map((c) => ({
        ...c,
        previousCentavos: before.find((b) => b.id === c.id)?.amountCentavos ?? 0,
      })),
      // Spent on last month but not this one: still worth seeing.
      ...before
        .filter((b) => !now.some((c) => c.id === b.id))
        .map((b) => ({ ...b, previousCentavos: b.amountCentavos, amountCentavos: 0 })),
    ];
  }, [m, categories]);

  const previousName = monthName(m.previousMonth);
  /** A running month is compared with the same days of the month before. */
  const byNow = m.throughDay === null ? '' : ' by this day';
  const hasPrevious = m.previousExpenses.length > 0;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.amountCentavos, r.previousCentavos)));

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-2">
        <StitchButton
          variant="outlined"
          size="icon"
          aria-label={`Show ${monthName(m.previousMonth, true)}`}
          disabled={month <= firstMonth}
          onClick={() => setMonth(m.previousMonth)}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </StitchButton>
        <h3 className="chest-section-title" aria-live="polite">
          {monthName(month, true)}
        </h3>
        <StitchButton
          variant="outlined"
          size="icon"
          aria-label={`Show ${monthName(shiftMonthKey(month, 1), true)}`}
          disabled={month >= thisMonth}
          onClick={() => setMonth(shiftMonthKey(month, 1))}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </StitchButton>
      </div>

      <p className="mt-5 text-[40px] font-semibold leading-none tracking-[-0.03em] text-[var(--c-tertiary)] tabular">
        {formatPHP(m.spentCentavos)}
      </p>
      <p className="mt-2 text-[14px] text-[var(--c-muted)] tabular">
        {hasPrevious
          ? `${difference(m.spentCentavos, m.previousSpentCentavos, previousName)}${byNow} (${formatPHP(m.previousSpentCentavos)}).`
          : `Nothing logged in ${previousName}${byNow}, so there is nothing to compare yet.`}
        {m.throughDay !== null &&
          m.previousTotalCentavos > 0 &&
          ` ${previousName} ended at ${formatPHP(m.previousTotalCentavos)}.`}
      </p>

      {rows.length === 0 ? (
        <p className="mt-5 text-[14px] font-medium text-[var(--c-muted)]">
          No expenses in {monthName(month)} yet.
        </p>
      ) : (
        <ul className="mt-5 space-y-4" aria-label={`${monthName(month)} by category`}>
          {rows.map((r) => (
            <li key={r.id} className="grid grid-cols-[38px_minmax(0,1fr)] items-center gap-x-3">
              <CategoryMedallion icon={r.icon} name={r.label} color={r.color} size={38} />
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-3 text-[14px] font-semibold text-[var(--c-tertiary)]">
                  <span className="min-w-0 break-words">{r.label}</span>
                  <span className="shrink-0 tabular">{formatPHP(r.amountCentavos)}</span>
                </div>
                <div className="mt-1.5 space-y-1" aria-hidden="true">
                  <div className="h-2.5 overflow-hidden rounded-full sk-well">
                    <div
                      className="h-full rounded-full sk-enamel"
                      style={
                        {
                          width: `${(r.amountCentavos / max) * 100}%`,
                          '--enamel': r.color,
                        } as React.CSSProperties
                      }
                    />
                  </div>
                  {hasPrevious && (
                    <div
                      className="h-1 rounded-full bg-[var(--c-border-strong)]"
                      style={{ width: `${(r.previousCentavos / max) * 100}%` }}
                    />
                  )}
                </div>
                {hasPrevious && (
                  <p className="mt-1 text-[13px] text-[var(--c-muted)] tabular">
                    {difference(r.amountCentavos, r.previousCentavos, previousName)}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {hasPrevious && rows.length > 0 && (
        <p className="mt-4 flex items-center gap-2 text-[13px] text-[var(--c-muted)]">
          <span className="h-1 w-6 rounded-full bg-[var(--c-border-strong)]" aria-hidden="true" />
          The thin line is {previousName}.
        </p>
      )}
    </div>
  );
};

export const MonthlySpendingDialog: React.FC<
  MonthlySpendingProps & { isOpen: boolean; onClose: () => void }
> = ({ isOpen, onClose, ...rest }) => (
  <StitchDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
    <StitchDialogContent className="w-[min(92vw,520px)]">
      <StitchDialogTitle className="chest-section-title">Monthly spending</StitchDialogTitle>
      <StitchDialogDescription className="mt-1 text-[14px] font-medium text-[var(--c-muted)]">
        Where your money went, next to the month before.
      </StitchDialogDescription>
      <MonthlySpending {...rest} />
    </StitchDialogContent>
  </StitchDialog>
);
