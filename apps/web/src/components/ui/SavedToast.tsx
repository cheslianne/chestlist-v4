import { Check } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

/**
 * The small "Saved…" message in the corner, with up to two follow-ups such as Undo. The live
 * region stays mounted so screen readers read each new message aloud; only the pill comes and goes.
 */
export function SavedToast({
  message,
  actions = [],
  className,
}: {
  message: string | null;
  actions?: ToastAction[];
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        'pointer-events-none fixed right-6 z-50 max-w-[min(26rem,calc(100vw-3rem))]',
        className
      )}
    >
      {message && (
        <div className="pointer-events-auto rounded-[14px] bg-[var(--c-tertiary)] p-3.5 px-4 text-xs text-[var(--c-on-tertiary)] shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--c-primary-btn)] text-[var(--c-on-primary)]"
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{message}</span>
          </div>
          {actions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1 pl-5">
              {actions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={a.onClick}
                  className="min-h-9 pointer-coarse:min-h-11 cursor-pointer rounded-[10px] px-2 text-[13px] font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
