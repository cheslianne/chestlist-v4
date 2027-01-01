import * as React from 'react';
import { cn } from '../../lib/cn';

const part = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('en-US', options);

/** A tear-off desk calendar leaf. Decorative: the page writes the same date in words beside it. */
export const DateBlock: React.FC<{ date: string; className?: string }> = ({ date, className }) => (
  <span aria-hidden="true" className={cn('at-dateblock', className)}>
    <span className="at-dateblock__head">{part(date, { month: 'short' })}</span>
    <span className="at-dateblock__day">{Number(date.slice(8, 10))}</span>
    <span className="text-[12px] font-medium text-[var(--c-muted)]">
      {part(date, { weekday: 'short' })}
    </span>
  </span>
);
