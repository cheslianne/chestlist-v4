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
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { AlertTriangle, AlertOctagon, Plus, Pencil, Trash2 } from 'lucide-react';
import { CategoryIcon } from './ui/CategoryIcon';
import { cn } from '../lib/cn';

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

  const isPhone = useMediaQuery(PHONE_QUERY);
  const [showAllLimits, setShowAllLimits] = useState(false);
  // Phones show the limits that need attention first (80% used or more), and the rest on request.
  const nearLimit = limitedCategories.filter((c) => c.percent >= 80);
  const shortList = nearLimit.length > 0 ? nearLimit : limitedCategories.slice(0, 2);
  const shownLimits = isPhone && !showAllLimits ? shortList : limitedCategories;
  const hiddenLimits = limitedCategories.length - shownLimits.length;

  const [isAdding, setIsAdding] = useState(false);
  const [selectedCatKey, setSelectedCatKey] = useState<string>('');
  const [limitPesosStr, setLimitPesosStr] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<{ key: string; name: string } | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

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
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <h3 id="weekly-category-limits-heading" className="chest-section-title">
          Weekly limits
        </h3>
        {onSetLimit && limitedCategories.length > 0 && (
          <StitchButton variant="outlined" size="sm" onClick={openAddForm}>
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
        <div className="chest-card flex flex-wrap items-center justify-between gap-4 p-5">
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
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {shownLimits.map((cat, i) => {
            const catKey = cat.key || cat.id || cat.name;
            const isOver = cat.spentCentavos > cat.limitCentavos;
            const isAtLimit = !isOver && cat.spentCentavos === cat.limitCentavos;
            const isWarning = !isOver && !isAtLimit && cat.percent >= 80;
            const status = isOver
              ? 'Over your limit'
              : isAtLimit
                ? 'Limit reached'
                : isWarning
                  ? 'Almost at your limit'
                  : null;
            const StatusIcon = isOver ? AlertOctagon : AlertTriangle;

            return (
              <li
                key={catKey}
                className="chest-card flex flex-col p-4"
                style={{ '--cat': cat.color, '--i': i } as React.CSSProperties}
              >
                <div className="flex items-center gap-3">
                  <span className="chest-cat-tile" aria-hidden="true">
                    <CategoryIcon icon={cat.icon} size={22} />
                  </span>
                  <h4 className="min-w-0 flex-1 truncate text-[15px] font-bold text-[var(--c-tertiary)]">
                    {cat.name}
                  </h4>
                  <span className="-mr-1.5 flex shrink-0">
                    {onSetLimit && (
                      <button
                        type="button"
                        onClick={() => openEditForCategory(cat)}
                        className="chest-icon-action"
                        aria-label={`Edit limit for ${cat.name}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {onRemoveLimit && (
                      <button
                        type="button"
                        data-tone="danger"
                        onClick={() => {
                          setRemoveError(null);
                          setConfirmRemove({ key: catKey, name: cat.name });
                        }}
                        className="chest-icon-action"
                        aria-label={`Remove limit for ${cat.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </div>

                <p
                  className={cn(
                    'mt-3 text-[20px] font-extrabold leading-none tracking-[-0.02em] tabular',
                    isOver ? 'text-[var(--c-alert)]' : 'text-[var(--c-tertiary)]'
                  )}
                >
                  {isOver
                    ? `${formatPHP(cat.spentCentavos - cat.limitCentavos)} over`
                    : `${formatPHP(cat.limitCentavos - cat.spentCentavos)} left`}
                </p>

                <div
                  role="progressbar"
                  aria-label={`${cat.name} weekly limit used`}
                  aria-valuenow={Math.min(cat.percent, 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="chest-meter mt-3"
                >
                  <div
                    className="chest-meter__fill chest-fill-in"
                    style={{
                      width: `${Math.min(cat.percent, 100)}%`,
                      backgroundColor: isOver
                        ? 'var(--c-alert)'
                        : 'color-mix(in oklab, var(--cat) 80%, var(--c-tertiary))',
                    }}
                  />
                </div>

                <p className="mt-2 text-[13px] font-medium text-[var(--c-muted)] tabular">
                  {formatPHP(cat.spentCentavos)} of {formatPHP(cat.limitCentavos)}
                </p>
                {status && (
                  <p
                    className={cn(
                      'mt-2 inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-[12px] font-bold',
                      isOver
                        ? 'bg-[var(--c-alert-soft)] text-[var(--c-alert)]'
                        : 'bg-[var(--c-warning-soft)] text-[var(--c-sticky-muted)]'
                    )}
                  >
                    <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {status}
                  </p>
                )}
              </li>
            );
          })}
          {hiddenLimits > 0 && (
            <li>
              <StitchButton
                variant="outlined"
                className="w-full"
                onClick={() => setShowAllLimits(true)}
              >
                Show {hiddenLimits} more {hiddenLimits === 1 ? 'limit' : 'limits'}
              </StitchButton>
            </li>
          )}
        </ul>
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
