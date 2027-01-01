import * as React from 'react';
import { cn } from '../../lib/cn';

/** The Chestlist crest: a ceramic disc in a brass ring, with the chest pressed into it (ADR-082). */
export const Crest: React.FC<{ size?: number; className?: string }> = ({
  size = 46,
  className,
}) => (
  <span
    aria-hidden="true"
    className={cn('at-crest', className)}
    style={{ '--crest': `${size}px` } as React.CSSProperties}
  >
    <svg viewBox="0 0 24 24" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path
        d="M4 10V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2z"
        fill="color-mix(in srgb, currentcolor 26%, transparent)"
        stroke="currentcolor"
        strokeWidth="1.7"
      />
      <rect
        x="3.4"
        y="10"
        width="17.2"
        height="9.6"
        rx="2"
        fill="color-mix(in srgb, currentcolor 12%, transparent)"
        stroke="currentcolor"
        strokeWidth="1.7"
      />
      <circle
        cx="12"
        cy="12.6"
        r="2.3"
        fill="var(--c-brass)"
        stroke="currentcolor"
        strokeWidth="1.3"
      />
    </svg>
  </span>
);
