import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/cn';

interface StitchProgressTrackProps {
  value: number;
  tone?: 'primary' | 'secondary' | 'tertiary' | 'alert';
  label: string;
  className?: string;
}

const TONE_MAP = {
  primary: 'var(--c-primary)',
  secondary: 'var(--c-secondary)',
  tertiary: 'var(--c-tertiary)',
  alert: 'var(--c-alert)',
} as const;

/**
 * Carved track with a glossy enamel fill that springs to its value (ADR-082).
 */
export const StitchProgressTrack: React.FC<StitchProgressTrackProps> = ({
  value,
  tone = 'primary',
  label,
  className,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cn('sk-well h-3 w-full overflow-hidden rounded-full p-[2px]', className)}
    >
      <motion.div
        className="sk-enamel h-full rounded-full"
        style={{ '--enamel': TONE_MAP[tone] } as React.CSSProperties}
        initial={false}
        animate={{ width: `${clamped}%` }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      />
    </div>
  );
};
