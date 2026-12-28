import React, { useState } from 'react';
import { centavosToPesos, formatPHP, getUserSafeErrorMessage, pesosToCentavos } from '../api';
import { CategoryConfig } from '@chestlist/domain/types';
import { StitchButton } from './ui/Button';
import {
  ConfirmDialog,
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
} from './ui/Dialog';
import { AlertTriangle, AlertOctagon, Plus, Pencil } from 'lucide-react';
import { cn } from '../lib/cn';

const SQUARES = Array.from({ length: 10 }, (_, i) => i);

interface CategoryWithUsage extends CategoryConfig {
  spentCentavos: number;
  percent: number;
}

interface CategoryLimitsGridProps {
  categories: CategoryWithUsage[];
  onSetLimit?: (categoryIdOrKey: string, limitCentavos: number) => Promise<void>;
  onRemoveLimit?: (categoryIdOrKey: string) => Promise<void>;
}

export const CategoryLimitsGrid: React.FC<CategoryLimitsGridProps> = ({
  categories,
  onSetLimit,
  onRemoveLimit,
}) => {
  const limitedCategories = categories.filter((c) => c.limitCentavos > 0);
  const unlimitedCategories = categories.filter((c) => c.limitCentavos <= 0);

  const [isAdding, setIsAdding] = useState(false);
  const [selectedCatKey, setSelectedCatKey] = useState<string>('');
  const [limitPesosStr, setLimitPesosStr] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<{ key: string; name: string } | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const selectedWithLimit = limitedCategories.find(
    (c) => (c.key || c.id || c.name) === selectedCatKey
  );

  const openAddForm = () => {
    const firstAvailable = unlimitedCategories[0] || categories[0];
    setSelectedCatKey(firstAvailable?.key || firstAvailable?.name || '');
    setLimitPesosStr(
      firstAvailable?.limitCentavos ? centavosToPesos(firstAvailable.limitCentavos).toString() : ''
    );
    setErrorMsg(null);
    setIsAdding(true);
  };

  const openEditForCategory = (cat: CategoryWithUsage) => {
    setSelectedCatKey(cat.key || cat.id || cat.name);
    setLimitPesosStr(centavosToPesos(cat.limitCentavos).toString());
    setErrorMsg(null);
    setIsAdding(true);
  };

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSetLimit || !selectedCatKey) return;
    const numeric = parseFloat(limitPesosStr);
    if (isNaN(numeric) || numeric <= 0) {
      setErrorMsg('Enter a weekly limit greater than ₱0.');
      return;
    }

    try {
      setIsSaving(true);
      setErrorMsg(null);
      await onSetLimit(selectedCatKey, pesosToCentavos(numeric));
      setIsAdding(false);
      setLimitPesosStr('');
    } catch (err) {
      setErrorMsg(getUserSafeErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmRemove = async (catKey: string) => {
    if (!onRemoveLimit) return;
    try {
      setRemovingKey(catKey);
      setRemoveError(null);
      await onRemoveLimit(catKey);
      setConfirmRemove(null);
    } catch (err) {
      setConfirmRemove(null);
      setRemoveError(getUserSafeErrorMessage(err));
    } finally {
      setRemovingKey(null);
    }
  };

  return (
    <section aria-labelledby="weekly-category-limits-heading" className="w-full">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h3 id="weekly-category-limits-heading" className="chest-section-title">
          Weekly limits
        </h3>
        {onSetLimit && limitedCategories.length > 0 && (
          <StitchButton variant="ghost" size="sm" className="-mr-3" onClick={openAddForm}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add limit
          </StitchButton>
        )}
      </div>

      {removeError && (
        <div
          role="alert"
          className="mb-3.5 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--c-alert)]/30 bg-[var(--c-alert-soft)] p-3 text-[13px] font-medium text-[var(--c-alert)]"
        >
          <span>{removeError}</span>
          <button
            type="button"
            onClick={() => setRemoveError(null)}
            className="shrink-0 cursor-pointer font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {limitedCategories.length === 0 ? (
        <div className="space-y-3">
          <p className="max-w-[56ch] text-[14px] font-medium text-[var(--c-muted)]">
            Set a weekly limit on a category, like Food or Shopping, to see it fill up before you
            overspend.
          </p>
          {onSetLimit && categories.length > 0 && (
            <StitchButton variant="outlined" onClick={openAddForm}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Set your first limit
            </StitchButton>
          )}
        </div>
      ) : (
        <ul>
          {limitedCategories.map((cat) => {
            const isOver = cat.spentCentavos > cat.limitCentavos;
            const status = isOver
              ? 'Over your limit'
              : cat.spentCentavos === cat.limitCentavos
                ? 'Limit reached'
                : cat.percent >= 80
                  ? 'Almost at your limit'
                  : null;
            const StatusIcon = isOver ? AlertOctagon : AlertTriangle;
            const used = Math.min(cat.percent, 100);

            return (
              <li
                key={cat.key || cat.id || cat.name}
                className="nb-limit group"
                style={{ '--cat': cat.color } as React.CSSProperties}
              >
                <h4 className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold text-[var(--c-tertiary)]">
                  <span className={cn('truncate', status && 'nb-mark')}>{cat.name}</span>
                  {status && (
                    <StatusIcon
                      className={cn('h-4 w-4 shrink-0', isOver && 'text-[var(--c-alert)]')}
                      aria-hidden="true"
                    />
                  )}
                </h4>
                <div
                  role="progressbar"
                  aria-label={`${cat.name} weekly limit used`}
                  aria-valuenow={used}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuetext={`${formatPHP(cat.spentCentavos)} of ${formatPHP(cat.limitCentavos)}${status ? `, ${status.toLowerCase()}` : ''}`}
                  className="nb-squares"
                >
                  {SQUARES.map((n) => (
                    <i
                      key={n}
                      style={
                        {
                          '--fill': Math.min(1, Math.max(0, used / 10 - n)),
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
                <p
                  className={cn(
                    'text-right text-[14px] font-medium tabular',
                    isOver ? 'font-semibold text-[var(--c-alert)]' : 'text-[var(--c-tertiary)]'
                  )}
                >
                  {isOver
                    ? `${formatPHP(cat.spentCentavos - cat.limitCentavos)} over`
                    : cat.limitCentavos === cat.spentCentavos
                      ? 'Used up'
                      : `${formatPHP(cat.limitCentavos - cat.spentCentavos)} left`}
                </p>
                {onSetLimit && (
                  <>
                    <Pencil
                      className="h-4 w-4 text-[var(--c-muted)] max-sm:hidden"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => openEditForCategory(cat)}
                      className="absolute inset-0 cursor-pointer rounded-[6px] outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]"
                      aria-label={`Edit limit for ${cat.name}`}
                    />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {onSetLimit && limitedCategories.length > 0 && (
        <p className="mt-2 text-[13px] font-medium text-[var(--c-muted)] sm:hidden">
          Tap a limit to change it.
        </p>
      )}

      <StitchDialog open={isAdding && Boolean(onSetLimit)} onOpenChange={setIsAdding}>
        <StitchDialogContent className="w-[min(92vw,420px)]">
          <StitchDialogTitle className="chest-section-title">Weekly limit</StitchDialogTitle>
          <StitchDialogDescription className="mt-1 text-[14px] font-medium text-[var(--c-muted)]">
            You get a warning at 80% of the limit.
          </StitchDialogDescription>
          <form onSubmit={handleSaveLimit} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="category-limit-select"
                className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
              >
                Category
              </label>
              <select
                id="category-limit-select"
                value={selectedCatKey}
                onChange={(e) => {
                  const nextKey = e.target.value;
                  setSelectedCatKey(nextKey);
                  const found = categories.find((c) => (c.key || c.id || c.name) === nextKey);
                  setLimitPesosStr(
                    found && found.limitCentavos > 0
                      ? centavosToPesos(found.limitCentavos).toString()
                      : ''
                  );
                }}
                className="chest-input min-h-11 w-full px-3 py-2 text-[14px]"
              >
                {categories.map((c) => (
                  <option key={c.key || c.id || c.name} value={c.key || c.id || c.name}>
                    {c.name}
                    {c.limitCentavos > 0 ? ` (${formatPHP(c.limitCentavos)})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="category-limit-amount"
                className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
              >
                Limit each week
              </label>
              <div className="relative">
                <span
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-bold text-[var(--c-muted)]"
                  aria-hidden="true"
                >
                  ₱
                </span>
                <input
                  id="category-limit-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="1"
                  value={limitPesosStr}
                  aria-invalid={errorMsg ? 'true' : 'false'}
                  aria-describedby={errorMsg ? 'category-limit-error' : undefined}
                  onChange={(e) => {
                    setLimitPesosStr(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="1000"
                  className="chest-input min-h-11 w-full py-2 pl-8 pr-3 text-[14px] font-semibold tabular"
                />
              </div>
              {errorMsg && (
                <p
                  id="category-limit-error"
                  className="mt-1.5 text-[13px] font-medium text-[var(--c-alert)]"
                  role="alert"
                >
                  {errorMsg}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1 max-sm:flex-col-reverse">
              {onRemoveLimit && selectedWithLimit && (
                <StitchButton
                  variant="ghost"
                  className="sm:mr-auto text-[var(--c-alert)]"
                  onClick={() => {
                    setIsAdding(false);
                    setRemoveError(null);
                    setConfirmRemove({ key: selectedCatKey, name: selectedWithLimit.name });
                  }}
                >
                  Remove limit
                </StitchButton>
              )}
              <StitchButton variant="outlined" onClick={() => setIsAdding(false)}>
                Cancel
              </StitchButton>
              <StitchButton type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Save limit'}
              </StitchButton>
            </div>
          </form>
        </StitchDialogContent>
      </StitchDialog>

      <ConfirmDialog
        open={confirmRemove !== null}
        onOpenChange={(open) => !open && setConfirmRemove(null)}
        title={`Remove the ${confirmRemove?.name ?? ''} limit?`}
        description="Your expenses stay. Only the weekly limit goes away."
        confirmLabel="Remove limit"
        busyLabel="Removing…"
        busy={removingKey !== null}
        onConfirm={() => confirmRemove && void handleConfirmRemove(confirmRemove.key)}
      />
    </section>
  );
};
