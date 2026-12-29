import * as React from 'react';
import { motion } from 'motion/react';

/** A checkbox drawn in ink; ticking it draws the check mark (ADR-081). */
export const InkCheck: React.FC<{
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  /** Names what is being checked, e.g. "Mark done: Buy milk". */
  label: string;
  disabled?: boolean;
}> = ({ checked, onCheckedChange, label, disabled }) => (
  <button
    type="button"
    aria-pressed={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onCheckedChange(!checked)}
    className="nb-check"
  >
    <span>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
        <motion.path
          d="M4 13l5 5.5L20.5 5"
          fill="none"
          stroke="var(--c-on-secondary)"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
    </span>
  </button>
);
