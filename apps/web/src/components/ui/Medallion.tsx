import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const medallionVariants = cva(
  'inline-flex shrink-0 items-center justify-center sk-enamel rounded-full',
  {
    variants: {
      tone: {
        primary: '[--enamel:var(--c-primary-btn)] text-[var(--c-on-primary)]',
        secondary: '[--enamel:var(--c-secondary)] text-[var(--c-on-secondary)]',
        tertiary: '[--enamel:var(--c-tertiary)] text-[var(--c-on-tertiary)]',
        alert: '[--enamel:var(--c-alert)] text-[var(--c-card-pure)]',
      },
      size: {
        sm: 'h-8 w-8',
        md: 'h-10 w-10',
        lg: 'h-12 w-12',
      },
    },
    defaultVariants: {
      tone: 'primary',
      size: 'md',
    },
  }
);

export interface StitchMedallionProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof medallionVariants> {}

export const StitchMedallion: React.FC<StitchMedallionProps> = ({
  className,
  tone,
  size,
  ...props
}) => <span className={cn(medallionVariants({ tone, size }), className)} {...props} />;
