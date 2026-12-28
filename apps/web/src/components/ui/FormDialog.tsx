import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { linkFieldLabels } from '../../hooks/useDialogA11y';
import { StitchButton } from './Button';
import {
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
} from './Dialog';

interface FormDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** Ties labels written without `htmlFor` to their field, also for fields that appear later. */
const LabelledBody: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const body = ref.current;
    if (!body) return;
    linkFieldLabels(body);
    const observer = new MutationObserver(() => linkFieldLabels(body));
    observer.observe(body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="mt-5">
      {children}
    </div>
  );
};

/** A dialog that holds one form: title, one line of help, fields, actions (ADR-080). */
export const FormDialog: React.FC<FormDialogProps> = ({
  open,
  onClose,
  title,
  description,
  className = 'w-[min(92vw,460px)]',
  children,
}) => (
  <StitchDialog open={open} onOpenChange={(next) => !next && onClose()}>
    <StitchDialogContent
      className={className}
      {...(description ? {} : { 'aria-describedby': undefined })}
    >
      <StitchDialogTitle className="chest-section-title pr-10">{title}</StitchDialogTitle>
      {description && (
        <StitchDialogDescription className="mt-1 pr-10 text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
          {description}
        </StitchDialogDescription>
      )}
      <LabelledBody>{children}</LabelledBody>
    </StitchDialogContent>
  </StitchDialog>
);

/** Cancel and submit, side by side on laptops and stacked with submit on top on phones. */
export const FormDialogActions: React.FC<{
  onCancel: () => void;
  cancelLabel?: string;
  submitLabel: string;
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
}> = ({
  onCancel,
  cancelLabel = 'Cancel',
  submitLabel,
  busyLabel = 'Saving…',
  busy = false,
  disabled = false,
}) => (
  <div className="flex justify-end gap-2 pt-2 max-sm:flex-col-reverse">
    <StitchButton variant="outlined" onClick={onCancel}>
      {cancelLabel}
    </StitchButton>
    <StitchButton type="submit" disabled={busy || disabled}>
      {busy ? busyLabel : submitLabel}
    </StitchButton>
  </div>
);

/** Says what failed, with a way to try again when trying again can help. */
export const ErrorNote: React.FC<{
  message: string;
  onRetry?: () => void;
  busy?: boolean;
  className?: string;
}> = ({ message, onRetry, busy, className = '' }) => (
  <div
    role="alert"
    className={`flex items-center justify-between gap-3 rounded-[12px] bg-[var(--c-alert-soft)] px-3 py-2 text-[13px] font-semibold text-[var(--c-alert)] ${className}`}
  >
    <span className="flex items-start gap-2">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {message}
    </span>
    {onRetry && (
      <StitchButton size="sm" variant="outlined" disabled={busy} onClick={onRetry}>
        Try again
      </StitchButton>
    )}
  </div>
);
