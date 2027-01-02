import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

/**
 * Keycap buttons (ADR-082): 2px thick, and pressing collapses them. `--key` colors the edge.
 * - primary: the one main action color
 * - secondary: green, only for putting money into savings (ADR-087)
 * - inverted: a filled dark keycap
 * - outlined: a porcelain key
 * - tinted: a soft flat fill, for a helpful next step beside text
 * - ghost: no key until pointed at
 */
const stitchButtonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] font-semibold tracking-[-0.005em] cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-primary-btn)]',
  {
    variants: {
      variant: {
        primary:
          'sk-btn bg-[var(--c-primary-btn)] text-[var(--c-on-primary)] hover:bg-[var(--c-primary-hover)]',
        secondary:
          'sk-btn [--key:var(--c-secondary)] bg-[var(--c-secondary)] text-[var(--c-on-secondary)] hover:brightness-95',
        inverted:
          'sk-btn [--key:var(--c-tertiary)] bg-[var(--c-tertiary)] text-[var(--c-on-tertiary)] hover:brightness-95',
        outlined: 'sk-raised text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]',
        tinted:
          'bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)] transition-colors hover:bg-[color-mix(in_srgb,var(--c-primary)_22%,var(--c-primary-soft))]',
        ghost: 'bg-transparent transition-colors text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]',
      },
      size: {
        sm: 'h-9 px-3.5 text-[13px]',
        md: 'h-11 px-4.5 text-[14px]',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'h-11 w-11 p-0 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface StitchButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof stitchButtonVariants> {
  asChild?: boolean;
}

export const StitchButton = React.forwardRef<HTMLButtonElement, StitchButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(stitchButtonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);
StitchButton.displayName = 'StitchButton';

export { stitchButtonVariants };
