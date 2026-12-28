import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const stitchCardVariants = cva(
  'sk-card chest-v4-card rounded-[24px] border p-5 transition-all duration-200',
  {
    variants: {
      tone: {
        default: 'bg-[var(--c-card)]',
        pure: 'bg-[var(--c-card-pure)]',
        primarySoft: 'bg-[var(--c-primary-soft)] border-[var(--c-border-strong)]',
        secondarySoft: 'bg-[var(--c-secondary-soft)] border-[var(--c-border-strong)]',
      },
      interactive: {
        true: 'chest-v4-card--interactive cursor-pointer',
        false: '',
      },
    },
    defaultVariants: {
      tone: 'default',
      interactive: false,
    },
  }
);

export interface StitchCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof stitchCardVariants> {}

export const StitchCard = React.forwardRef<HTMLDivElement, StitchCardProps>(
  ({ className, tone, interactive, ...props }, ref) => (
    <div ref={ref} className={cn(stitchCardVariants({ tone, interactive }), className)} {...props} />
  )
);
StitchCard.displayName = 'StitchCard';
