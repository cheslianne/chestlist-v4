import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';

/** A round stamp. Ticking it presses glossy enamel into the well and draws the check (ADR-082). */
export const EnamelStamp: React.FC<{
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  /** Names what is being checked, e.g. "Mark done: Buy milk". */
  label: string;
}> = ({ checked, onCheckedChange, label }) => (
  <button
    type="button"
    aria-pressed={checked}
    aria-label={label}
    onClick={() => onCheckedChange(!checked)}
    className="at-stamp"
  >
    <span>
      <AnimatePresence initial={false}>
        {checked && (
          <motion.span
            key="enamel"
            className="sk-enamel grid h-[25px] w-[25px] place-items-center rounded-full"
            style={{ '--enamel': 'var(--c-positive)' } as React.CSSProperties}
            initial={{ scale: 1.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 620, damping: 24 }}
          >
            <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" aria-hidden="true">
              <motion.path
                d="M4.5 12.5l5 5L19.5 7"
                fill="none"
                stroke="var(--c-on-secondary)"
                strokeWidth={3.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.22, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  </button>
);
