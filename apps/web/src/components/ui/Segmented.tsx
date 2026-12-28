import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/cn';

export interface StitchSegmentedProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: React.ReactNode }>;
  ariaLabel: string;
  className?: string;
}

/**
 * Switches how one section is shown, such as Week or Month (ADR-079). Page sections use
 * `StitchAnimatedTabs`, which looks the same one size up. The raised pill slides to the choice.
 */
export function StitchSegmented<T extends string>({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: StitchSegmentedProps<T>) {
  const pillId = React.useId();
  return (
    <div role="group" aria-label={ariaLabel} className={cn('chest-segmented', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onValueChange(o.value)}
          className="chest-segmented__item"
        >
          {o.value === value && (
            <motion.span
              layoutId={pillId}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="chest-segmented__pill"
            />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}
