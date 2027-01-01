import * as React from 'react';
import { cn } from '../../lib/cn';
import { ClayIcon, type ClayIconName } from './ClayIcon';
import { TactilePushpin } from './Tactile';

export interface EmptyStateProps {
  icon: ClayIconName;
  title: string;
  /** One sentence on what will show here and how to start. */
  children: React.ReactNode;
  /** The one button that fills this space. Leave out when the form is already in view. */
  action?: React.ReactNode;
  /** Heading level that fits the page outline. */
  as?: 'h2' | 'h3' | 'h4';
  className?: string;
}

/** A pinned paper card for a list with nothing in it yet (ADR-077). */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  children,
  action,
  as: Heading = 'h2',
  className,
}) => (
  <div
    className={cn(
      'sk-paper sk-paper--stacked mx-auto flex max-w-md flex-col items-center gap-2 rounded-[14px] px-6 pb-6 pt-8 text-center',
      className
    )}
  >
    <TactilePushpin className="absolute -top-2.5 left-1/2 -translate-x-1/2" />
    <ClayIcon name={icon} size={64} />
    <Heading className="font-display text-[19px] leading-snug text-[var(--c-tertiary)]">
      {title}
    </Heading>
    <p className="max-w-[38ch] text-[13px] font-semibold leading-relaxed text-[var(--c-muted)]">
      {children}
    </p>
    {action && <div className="mt-2">{action}</div>}
  </div>
);
