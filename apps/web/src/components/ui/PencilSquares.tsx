import * as React from 'react';
import { cn } from '../../lib/cn';

/** Ten squares colored in by pencil, one per 10% (ADR-081). Always print the figure beside it. */
export const PencilSquares: React.FC<{
  percent: number;
  /** Any CSS color; the theme's secondary color when left out. */
  color?: string;
  className?: string;
}> = ({ percent, color = 'var(--c-secondary)', className }) => (
  <span
    className={cn('nb-squares', className)}
    style={{ '--cat': color } as React.CSSProperties}
    aria-hidden="true"
  >
    {Array.from({ length: 10 }, (_, i) => (
      <i
        key={i}
        style={{ '--fill': Math.max(0, Math.min(1, percent / 10 - i)) } as React.CSSProperties}
      />
    ))}
  </span>
);
