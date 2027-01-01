import * as React from 'react';
import { motion } from 'motion/react';
import { addCalendarDays, friendlyDate, getManilaWeekBounds } from '@chestlist/domain/dates';
import { cn } from '../../lib/cn';

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface WeekStripProps {
  selectedDate: string;
  todayDate: string;
  onSelectDate: (date: string) => void;
  /** Open tasks on a day, shown as up to three dots and read out in full. */
  openCount: (date: string) => number;
  className?: string;
}

/** Monday to Sunday, with the chosen day on a raised porcelain tile. Overview and Planner share it, so a week looks the same in both (ADR-079, ADR-082). */
export const WeekStrip: React.FC<WeekStripProps> = ({
  selectedDate,
  todayDate,
  onSelectDate,
  openCount,
  className,
}) => {
  const { weekStart } = getManilaWeekBounds(selectedDate);
  return (
    <nav aria-label="Pick a day this week" className={className}>
      <ol className="grid grid-cols-7 max-sm:-mx-2 sm:gap-1">
        {WEEKDAY_SHORT.map((label, i) => {
          const date = addCalendarDays(weekStart, i);
          const isSelected = date === selectedDate;
          const isToday = date === todayDate;
          const isResetDay = i === 6;
          const open = openCount(date);
          return (
            <li key={date}>
              <motion.button
                type="button"
                onClick={() => onSelectDate(date)}
                aria-pressed={isSelected}
                whileTap={{ scale: 0.94 }}
                className={cn(
                  'relative flex w-full flex-col items-center rounded-[10px] py-1.5 text-[var(--c-tertiary)] cursor-pointer outline-none hover:bg-[var(--c-soft)] focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] pointer-coarse:min-w-0'
                )}
                aria-current={isToday ? 'date' : undefined}
              >
                <span className="sr-only">
                  {friendlyDate(date)}
                  {isToday && ', today'}
                  {isResetDay && ', reset day'}
                  {open > 0 && `, ${open} open task${open === 1 ? '' : 's'}`}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'text-[12px]',
                    isToday
                      ? 'font-semibold text-[var(--c-tertiary)]'
                      : 'font-medium text-[var(--c-muted)]'
                  )}
                >
                  {label}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-[34px] w-[38px] items-center justify-center text-[16px] font-semibold leading-none tabular',
                    isSelected && 'at-picked'
                  )}
                >
                  {Number(date.slice(8, 10))}
                </span>
                <span className="mt-0.5 flex h-1.5 items-center gap-0.5" aria-hidden="true">
                  {Array.from({ length: Math.min(3, open) }, (_, k) => (
                    <span key={k} className="h-1.5 w-1.5 rounded-full bg-[var(--c-primary)]" />
                  ))}
                  {open === 0 && isResetDay && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--c-secondary)]" />
                  )}
                </span>
              </motion.button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
