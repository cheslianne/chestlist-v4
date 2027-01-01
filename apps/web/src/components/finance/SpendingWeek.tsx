import React, { useState } from 'react';
import { addCalendarDays, friendlyDate, getManilaWeekBounds } from '@chestlist/domain/dates';
import { formatPHP } from '@chestlist/domain/money';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';
import { WEEKDAY_SHORT } from '../ui';
import { cn } from '../../lib/cn';
import { totalsByCategory } from './expenseCategory';

const PLOT = 136;

/**
 * The week strip with money in it (ADR-079): Monday to Sunday, each day a carved slot filled
 * with enamel by category, against the amount an even day would use. Picking a day says what went on it.
 */
export const SpendingWeek: React.FC<{
  expenses: Expense[];
  categories: ExpenseCategory[];
  weeklyBudgetCentavos: number;
  today: string;
}> = ({ expenses, categories, weeklyBudgetCentavos, today }) => {
  const [picked, setPicked] = useState(today);
  const { weekStart } = getManilaWeekBounds(today);
  const evenDay = weeklyBudgetCentavos > 0 ? Math.round(weeklyBudgetCentavos / 7) : 0;

  const days = WEEKDAY_SHORT.map((label, i) => {
    const date = addCalendarDays(weekStart, i);
    const cats = totalsByCategory(
      expenses.filter((e) => e.date === date),
      categories
    );
    return { label, date, cats, total: cats.reduce((s, c) => s + c.amountCentavos, 0) };
  });
  const max = Math.max(evenDay * 1.25, ...days.map((d) => d.total), 100);
  const day = days.find((d) => d.date === picked) ?? days[0];
  const lineTop = PLOT - (evenDay / max) * PLOT;

  return (
    <div>
      <div className="relative">
        <ol className="grid grid-cols-7" aria-label="Spending by day">
          {days.map((d, i) => {
            const isPicked = d.date === day.date;
            return (
              <li key={d.date} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={isPicked}
                  // Seven bars share a phone row: 158px tall, about 40px wide.
                  data-dense
                  onClick={() => setPicked(d.date)}
                  className="group flex w-full cursor-pointer flex-col items-center rounded-[8px] outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] pointer-coarse:min-w-0"
                >
                  <span className="sr-only">
                    {friendlyDate(d.date)}: {formatPHP(d.total)} spent
                  </span>
                  <span
                    className="flex w-full items-end justify-center"
                    style={{ height: PLOT }}
                    aria-hidden="true"
                  >
                    <span className="sk-well flex h-full w-[60%] max-w-[36px] items-end overflow-hidden rounded-[14px] p-[3px]">
                      {d.total > 0 && (
                        <span
                          className="chest-bar-in flex w-full flex-col-reverse gap-[2px] overflow-hidden rounded-[11px]"
                          style={
                            {
                              height: `${Math.max(9, (d.total / max) * 100)}%`,
                              '--i': i,
                            } as React.CSSProperties
                          }
                        >
                          {d.cats.map((c) => (
                            <span
                              key={c.id}
                              className="sk-enamel"
                              style={
                                {
                                  flexGrow: c.amountCentavos,
                                  '--enamel': c.color,
                                } as React.CSSProperties
                              }
                            />
                          ))}
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex w-full flex-col items-center pt-2 text-[var(--c-tertiary)]"
                  >
                    <span className="text-[12px] font-semibold leading-tight text-[var(--c-muted)]">
                      {d.label}
                    </span>
                    <span
                      className={cn(
                        'mt-0.5 inline-flex h-8 min-w-9 items-center justify-center text-[16px] font-semibold leading-none tabular',
                        isPicked
                          ? 'at-picked'
                          : 'border-2 border-transparent group-hover:text-[var(--c-secondary-ink)]'
                      )}
                    >
                      {Number(d.date.slice(8, 10))}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {evenDay > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--c-muted)]/60"
            style={{ top: lineTop }}
          />
        )}
      </div>

      <div
        className="mt-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--c-muted)]"
        aria-live="polite"
      >
        <span className="font-semibold text-[var(--c-tertiary)] tabular">
          {day.date === today ? 'Today' : friendlyDate(day.date, 'short')}: {formatPHP(day.total)}
        </span>
        {day.total === 0 && <span>{day.date > today ? 'Not here yet' : 'Nothing spent'}</span>}
        {day.cats.slice(0, 4).map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1.5 tabular">
            <span
              className="h-2.5 w-2.5 rounded-[2px] ring-1 ring-[var(--c-tertiary)]/15"
              style={{ backgroundColor: c.color }}
              aria-hidden="true"
            />
            {c.label} {formatPHP(c.amountCentavos)}
          </span>
        ))}
        {evenDay > 0 && (
          <span className="ml-auto inline-flex items-center gap-1.5 max-sm:ml-0">
            <span
              className="w-4 border-t border-dashed border-[var(--c-muted)]"
              aria-hidden="true"
            />
            An even day is {formatPHP(Math.round(evenDay / 100) * 100)}
          </span>
        )}
      </div>
    </div>
  );
};
