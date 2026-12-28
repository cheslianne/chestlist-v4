import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { StitchButton } from './Button';

export const StitchDialog = DialogPrimitive.Root;
export const StitchDialogTrigger = DialogPrimitive.Trigger;
export const StitchDialogClose = DialogPrimitive.Close;

export const StitchDialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    hideClose?: boolean;
  }
>(
  (
    { className, children, hideClose = false, onOpenAutoFocus, onCloseAutoFocus, ...props },
    ref
  ) => {
    // Radix only returns focus to its own Trigger; most dialogs here are opened by state instead.
    const openerRef = React.useRef<HTMLElement | null>(null);
    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="chest-overlay" />
        <DialogPrimitive.Content
          ref={ref}
          onOpenAutoFocus={(e) => {
            openerRef.current = document.activeElement as HTMLElement | null;
            onOpenAutoFocus?.(e);
          }}
          onCloseAutoFocus={(e) => {
            if (onCloseAutoFocus) return onCloseAutoFocus(e);
            if (openerRef.current?.isConnected) {
              e.preventDefault();
              openerRef.current.focus();
            }
          }}
          className={cn(
            'chest-dialog-panel fixed left-1/2 top-1/2 z-50 max-h-[min(88dvh,860px)] w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[26px] p-6 focus-visible:outline-none',
            className,
            // Phones: a sheet on the bottom edge, whatever width the caller asked for.
            'max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none'
          )}
          {...props}
        >
          {children}
          {!hideClose && (
            <DialogPrimitive.Close
              aria-label="Close dialog"
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--c-muted)] transition-colors hover:bg-[var(--c-soft)] hover:text-[var(--c-tertiary)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--c-primary-btn)]"
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  }
);
StitchDialogContent.displayName = 'StitchDialogContent';

export const StitchDialogTitle = DialogPrimitive.Title;
export const StitchDialogDescription = DialogPrimitive.Description;

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  /** Names what happens, such as "Delete expense". */
  confirmLabel: string;
  cancelLabel?: string;
  /** `default` for a step that deletes nothing. */
  tone?: 'danger' | 'default';
  busyLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
}

/** Asks once before something is deleted or saved with a side effect. Focus starts on Cancel and goes back to where it was. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'danger',
  busyLabel = 'Deleting…',
  busy = false,
  onConfirm,
}) => {
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  return (
    <StitchDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <StitchDialogContent
        role="alertdialog"
        hideClose
        className="w-[min(92vw,400px)]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        <StitchDialogTitle className="chest-section-title">{title}</StitchDialogTitle>
        <StitchDialogDescription className="mt-2 text-[14px] font-medium leading-relaxed text-[var(--c-muted)]">
          {description}
        </StitchDialogDescription>
        <div className="mt-6 flex justify-end gap-2 max-sm:flex-col-reverse">
          <StitchButton
            ref={cancelRef}
            variant="outlined"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </StitchButton>
          <StitchButton
            disabled={busy}
            onClick={onConfirm}
            className={
              tone === 'danger'
                ? 'bg-[var(--color-danger)] text-[var(--color-on-danger)] hover:bg-[var(--color-danger-hover)]'
                : undefined
            }
          >
            {busy ? busyLabel : confirmLabel}
          </StitchButton>
        </div>
      </StitchDialogContent>
    </StitchDialog>
  );
};
