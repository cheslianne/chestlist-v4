import React, { useState } from 'react';
import { addCalendarDays, friendlyDate, getManilaWeekBounds } from '@chestlist/domain/dates';
import { formatPHP } from '@chestlist/domain/money';
import type { Expense, ExpenseCategory } from '@chestlist/domain/types';
import { WEEKDAY_SHORT } from '../ui';
import { cn } from '../../lib/cn';
import { totalsByCategory } from './expenseCategory';

const PLOT = 104;

/**
 * The week strip with money in it (ADR-079): Monday to Sunday, each day a flat stacked bar in
 * its category colours, against the amount an even day would use. Picking a day says what went on it.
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
        <ol className="grid grid-cols-7 gap-1" aria-label="Spending by day">
          {days.map((d, i) => {
            const isPicked = d.date === day.date;
            const future = d.date > today;
            return (
              <li key={d.date} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={isPicked}
                  // Seven bars share a phone row: 158px tall, about 40px wide.
                  data-dense
                  onClick={() => setPicked(d.date)}
                  className="group flex w-full cursor-pointer flex-col items-center rounded-[16px] outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] pointer-coarse:min-w-0"
                >
                  <span className="sr-only">
                    {friendlyDate(d.date)}: {formatPHP(d.total)} spent
                  </span>
                  <span
                    className="flex w-full items-end justify-center"
                    style={{ height: PLOT }}
                    aria-hidden="true"
                  >
                    {d.total > 0 ? (
                      <span
                        className="chest-bar-in flex w-[62%] max-w-[46px] flex-col-reverse gap-[2px] overflow-hidden rounded-[9px]"
                        style={
                          {
                            height: Math.max(8, (d.total / max) * PLOT),
                            '--i': i,
                          } as React.CSSProperties
                        }
                      >
                        {d.cats.map((c) => (
                          <span
                            key={c.id}
                            style={{ flexGrow: c.amountCentavos, backgroundColor: c.color }}
                          />
                        ))}
                      </span>
                    ) : (
                      <span
                        className={cn(
                          'h-1.5 w-[62%] max-w-[46px] rounded-full bg-[var(--c-soft)]',
                          future && 'opacity-60'
                        )}
                      />
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-2 flex w-full flex-col items-center rounded-[14px] py-1.5 transition-colors',
                      isPicked
                        ? 'bg-[var(--c-primary-btn)] text-white sk-btn'
                        : 'text-[var(--c-tertiary)] group-hover:bg-[var(--c-soft)]'
                    )}
                  >
                    <span
                      className={cn(
                        'text-[12px] font-bold leading-tight',
                        !isPicked && 'text-[var(--c-muted)]'
                      )}
                    >
                      {d.label}
                    </span>
                    <span className="text-[15px] font-extrabold leading-tight tabular">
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
        className="mt-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-semibold text-[var(--c-muted)]"
        aria-live="polite"
      >
        <span className="font-extrabold text-[var(--c-tertiary)] tabular">
          {day.date === today ? 'Today' : friendlyDate(day.date, 'short')}: {formatPHP(day.total)}
        </span>
        {day.total === 0 && <span>{day.date > today ? 'Not here yet' : 'Nothing spent'}</span>}
        {day.cats.slice(0, 4).map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1.5 tabular">
            <span
              className="h-2.5 w-2.5 rounded-[4px] ring-1 ring-[var(--c-tertiary)]/15"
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
