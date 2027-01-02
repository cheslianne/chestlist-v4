import React from 'react';
import { Check } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MoodSticker } from './ui';
import { cn } from '../lib/cn';

/** A colour tile you tick for a mood. */
export const MoodTile: React.FC<{
  moodKey: string;
  label: string;
  color: string;
  ticked: boolean;
  disabled: boolean;
  onToggle: () => void;
}> = ({ moodKey, label, color, ticked, disabled, onToggle }) => {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      aria-pressed={ticked}
      disabled={disabled}
      onClick={onToggle}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      className={cn(
        'relative flex flex-col items-center gap-0.5 rounded-[14px] px-1 pt-1.5 pb-1.5 cursor-pointer transition-colors',
        'outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        ticked ? 'sk-well' : 'sk-raised hover:-translate-y-0.5 transition-transform'
      )}
      style={
        ticked
          ? { backgroundColor: `color-mix(in srgb, ${color} 55%, var(--c-card-pure))` }
          : undefined
      }
    >
      <motion.span
        aria-hidden="true"
        className="block"
        animate={
          ticked && !reduce
            ? { y: [0, -7, 0], rotate: [0, -6, 4, 0], scale: [1, 1.08, 1] }
            : { y: 0, rotate: 0, scale: 1 }
        }
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <MoodSticker moodKey={moodKey} size={52} />
      </motion.span>
      <span className="text-[12px] font-semibold leading-tight text-[var(--c-tertiary)] text-center">
        {label}
      </span>
      <AnimatePresence>
        {ticked && (
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 22 }}
            className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full sk-btn"
            style={{ backgroundColor: 'var(--c-primary-btn)' }}
          >
            <Check className="h-3 w-3 text-[var(--c-on-primary)]" strokeWidth={3} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};
