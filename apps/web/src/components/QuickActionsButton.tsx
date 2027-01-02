import React, { useEffect, useRef, useState } from 'react';
import { BookHeart, ClipboardCheck, ListTodo, Plus, Wallet, X } from 'lucide-react';
import { cn } from '../lib/cn';

export type QuickAction = 'expense' | 'task' | 'checkin' | 'diary';

const ACTIONS: { id: QuickAction; label: string; icon: React.ElementType }[] = [
  { id: 'expense', label: 'Add expense', icon: Wallet },
  { id: 'task', label: 'Add task', icon: ListTodo },
  { id: 'checkin', label: 'Daily check-in', icon: ClipboardCheck },
  { id: 'diary', label: 'Write diary', icon: BookHeart },
];

/**
 * Always-there "+" for the four everyday actions (ADR-038). Same as the home-screen
 * shortcuts, for launchers that don't show app shortcuts on long-press.
 */
export const QuickActionsButton: React.FC<{
  onSelect: (action: QuickAction) => void;
  /**
   * 'rail' (laptop, md and up): a keycap in the sidebar, so it never sits on top of a row (ADR-082).
   * 'dock' (phone): a raised round button inside the bottom bar, so it never covers content (ADR-061).
   */
  placement?: 'rail' | 'dock';
  /** Icon only, when the rail is folded. */
  compact?: boolean;
}> = ({ onSelect, placement = 'rail', compact = false }) => {
  const inDock = placement === 'dock';
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const menuId = inDock ? 'quick-actions-menu-dock' : 'quick-actions-menu';

  useEffect(() => {
    if (!open) return;
    firstItemRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative', inDock && 'flex items-center justify-center')}>
      {open && (
        <ul
          id={menuId}
          aria-label="Quick actions"
          className={cn(
            'absolute z-50 flex w-max flex-col gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200',
            inDock
              ? 'bottom-[calc(100%+14px)] right-0 items-end'
              : 'bottom-[calc(100%+8px)] left-0 items-start'
          )}
        >
          {ACTIONS.map(({ id, label, icon: Icon }, i) => (
            <li key={id}>
              <button
                ref={i === 0 ? firstItemRef : undefined}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSelect(id);
                }}
                className="min-h-11 pl-3 pr-4 rounded-full bg-[var(--c-card-pure)] border border-[var(--c-border-strong)] shadow-[0_8px_20px_-6px_var(--c-shadow)] text-sm font-semibold text-[var(--c-tertiary)] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer hover:bg-[var(--c-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-primary)]"
              >
                <Icon className="w-4 h-4 shrink-0 text-[var(--c-primary-ink)]" aria-hidden="true" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? 'Close quick add' : 'Quick add: expense, task, check-in or diary'}
        className={cn(
          'sk-btn cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-primary)]',
          inDock
            ? '-mt-5 grid h-12 w-12 place-items-center rounded-full ring-4 ring-[var(--c-card-pure)]'
            : 'flex min-h-11 w-full items-center justify-center gap-2 text-[14px] font-semibold'
        )}
      >
        {open ? (
          <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        )}
        {!inDock && !compact && <span>{open ? 'Close' : 'Quick add'}</span>}
      </button>
    </div>
  );
};
