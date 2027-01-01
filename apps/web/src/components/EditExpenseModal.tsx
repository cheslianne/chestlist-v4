import React, { useId, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  centavosToPesos,
  createSubcategory,
  fromDbAccountType,
  getUserSafeErrorMessage,
  pesosToCentavos,
  resolveExpenseCategory,
  saveLearnedRule,
} from '../api';
import { AccountWallet, Expense, ExpenseCategory } from '@chestlist/domain/types';
import { Check, Trash2, AlertCircle, Plus } from 'lucide-react';
import { StitchDialog, StitchDialogContent, StitchDialogTitle } from './ui/Dialog';
import { CategoryIcon } from './ui/CategoryIcon';

interface EditExpenseModalProps {
  expense: Expense;
  categories?: ExpenseCategory[];
  useSubcategories?: boolean;
  accounts?: AccountWallet[];
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updates: Partial<Expense>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSubcategoryCreated?: () => Promise<void>;
}

export const EditExpenseModal: React.FC<EditExpenseModalProps> = ({
  expense,
  categories = DEFAULT_CATEGORIES,
  useSubcategories = true,
  accounts = [],
  isOpen,
  onClose,
  onSave,
  onDelete,
  onSubcategoryCreated,
}) => {
  const fieldId = useId();
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const activeCategories = categories.filter((c) => !c.isArchived);

  const initialCat = (() => {
    const directAll = categories.find(
      (c) =>
        (expense.categoryId && c.id === expense.categoryId) ||
        c.label.toLowerCase() === expense.category.toLowerCase() ||
        c.key.toLowerCase() === expense.category.toLowerCase()
    );
    if (directAll) return directAll;
    const resolved = resolveExpenseCategory(expense.category, expense.categoryId);
    return (
      categories.find((c) => c.key === resolved.key || c.id === resolved.id) ||
      activeCategories[0] ||
      DEFAULT_CATEGORIES[0]
    );
  })();

  const [title, setTitle] = useState(expense.title);
  const [amountStr, setAmountStr] = useState(centavosToPesos(expense.amountCentavos).toString());
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(initialCat.id);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | null>(
    expense.subcategoryId ?? null
  );
  const [date, setDate] = useState(expense.date);
  const [account, setAccount] = useState(expense.account || activeAccounts[0]?.name || 'GCash');
  const [note, setNote] = useState(expense.note || '');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<'save' | 'delete' | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isAddingSub, setIsAddingSub] = useState(false);
  const [newSubLabel, setNewSubLabel] = useState('');
  const [isCreatingSub, setIsCreatingSub] = useState(false);

  if (!isOpen) return null;

  const currentCategory = activeCategories.find((c) => c.id === selectedCategoryId) || initialCat;
  const activeSubs = currentCategory.subcategories.filter((s) => !s.isArchived);
  const currentSubcategory =
    useSubcategories && selectedSubcategoryId
      ? activeSubs.find((s) => s.id === selectedSubcategoryId) || null
      : null;

  const handleCreateSub = async () => {
    const cleaned = newSubLabel.trim().replace(/\s+/g, ' ').slice(0, 24).trim();
    if (!cleaned) return;
    try {
      setIsCreatingSub(true);
      const created = await createSubcategory(currentCategory.id, cleaned);
      setSelectedSubcategoryId(created.id);
      setNewSubLabel('');
      setIsAddingSub(false);
      await onSubcategoryCreated?.();
    } catch (err) {
      setSubmitError(getUserSafeErrorMessage(err));
    } finally {
      setIsCreatingSub(false);
    }
  };

  const performSave = async () => {
    const numericAmount = parseFloat(amountStr);
    if (!amountStr.trim() || isNaN(numericAmount) || numericAmount <= 0) {
      setAmountError('Enter an amount greater than ₱0.');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);
      setLastFailedAction(null);

      const categoryChanged =
        currentCategory.id !== initialCat.id ||
        (currentSubcategory?.id || null) !== (expense.subcategoryId ?? null);

      await onSave(expense.id, {
        title: title.trim(),
        amountCentavos: pesosToCentavos(numericAmount),
        category: currentCategory.label,
        categoryId: currentCategory.id,
        subcategoryId: useSubcategories ? currentSubcategory?.id || null : null,
        subcategoryLabel: useSubcategories ? currentSubcategory?.label || null : null,
        categoryUserConfirmed: categoryChanged ? true : expense.categoryUserConfirmed,
        date,
        account,
        note: note.trim(),
      });

      if (categoryChanged && title.trim().length >= 2) {
        await saveLearnedRule(
          title.trim(),
          currentCategory.id,
          useSubcategories ? currentSubcategory?.id || null : null
        );
      }

      onClose();
    } catch (err) {
      console.error('[Chestlist][EditExpenseModal][save]', err);
      setLastFailedAction('save');
      setSubmitError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSave();
  };

  const performDelete = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    setLastFailedAction(null);
    try {
      await onDelete(expense.id);
      onClose();
    } catch (err) {
      console.error('[Chestlist][EditExpenseModal][delete]', err);
      setLastFailedAction('delete');
      setSubmitError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <StitchDialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <StitchDialogContent className="w-[min(92vw,520px)]" aria-describedby={undefined}>
        <StitchDialogTitle className="chest-section-title">Edit expense</StitchDialogTitle>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div>
            <label
              htmlFor={`${fieldId}-title`}
              className="block text-[13px] font-semibold text-[var(--color-text)] mb-1"
            >
              Title
            </label>
            <input
              type="text"
              id={`${fieldId}-title`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="chest-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`${fieldId}-amount`}
                className="block text-[13px] font-semibold text-[var(--color-text)] mb-1"
              >
                Amount (PHP)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--color-muted)]">
                  ₱
                </span>
                <input
                  type="number"
                  step="any"
                  min="1"
                  id={`${fieldId}-amount`}
                  value={amountStr}
                  aria-invalid={amountError ? 'true' : 'false'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAmountStr(val);
                    const num = parseFloat(val);
                    if (!isNaN(num) && num > 0) {
                      setAmountError(null);
                    }
                  }}
                  className={`chest-input w-full pl-7 pr-3 py-2 text-sm tabular-numbers font-medium ${
                    amountError ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
                  }`}
                />
              </div>
              {amountError && (
                <p
                  className="mt-1 text-xs text-[var(--c-alert)] flex items-center gap-1 font-medium animate-in fade-in"
                  role="alert"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{amountError}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${fieldId}-date`}
                className="block text-[13px] font-semibold text-[var(--color-text)] mb-1"
              >
                Date
              </label>
              <input
                type="date"
                id={`${fieldId}-date`}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="chest-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Primary Categories */}
          <div>
            <p
              id={`${fieldId}-category`}
              className="block text-[13px] font-semibold text-[var(--color-text)] mb-1.5"
            >
              Category
            </p>
            <div
              role="group"
              aria-labelledby={`${fieldId}-category`}
              className="flex flex-wrap gap-1.5"
            >
              {activeCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={currentCategory.id === cat.id}
                  onClick={() => {
                    if (cat.id !== selectedCategoryId) {
                      setSelectedCategoryId(cat.id);
                      setSelectedSubcategoryId(null);
                      setIsAddingSub(false);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-[box-shadow,border-color] cursor-pointer inline-flex items-center gap-1 border ${
                    currentCategory.id === cat.id
                      ? 'ring-2 ring-[var(--color-primary)] shadow-xs border-[var(--c-border-strong)]'
                      : 'border-[var(--c-border-strong)] hover:border-[var(--c-border-strong)]'
                  }`}
                  style={{
                    backgroundColor: cat.color,
                    color: '#3A2E33',
                  }}
                >
                  <CategoryIcon icon={cat.icon} />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Subcategories */}
          {useSubcategories && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="block text-[13px] font-semibold text-[var(--color-text)]">
                  Subcategory ({currentCategory.label})
                </p>
                {selectedSubcategoryId && (
                  <button
                    type="button"
                    onClick={() => setSelectedSubcategoryId(null)}
                    className="text-[12px] text-[var(--color-muted)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeSubs.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      setSelectedSubcategoryId(selectedSubcategoryId === sub.id ? null : sub.id)
                    }
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all cursor-pointer border ${
                      selectedSubcategoryId === sub.id
                        ? 'bg-[var(--color-primary)] text-[var(--c-on-primary)] border-[var(--color-primary)] shadow-xs'
                        : 'bg-[var(--c-card-pure)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-primary)]/60'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
                {!isAddingSub && (
                  <button
                    type="button"
                    onClick={() => setIsAddingSub(true)}
                    className="px-2.5 py-1 rounded-full text-xs font-semibold border border-dashed border-[var(--color-primary)] text-[var(--c-primary-ink)] hover:bg-[var(--color-container)]/30 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add subcategory</span>
                  </button>
                )}
              </div>

              {isAddingSub && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="text"
                    value={newSubLabel}
                    onChange={(e) => setNewSubLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCreateSub();
                      }
                    }}
                    maxLength={24}
                    placeholder="New subcategory (max 24 chars)..."
                    className="chest-input flex-1 px-2.5 py-1.5 text-xs"
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={isCreatingSub || !newSubLabel.trim()}
                    onClick={() => void handleCreateSub()}
                    className="px-3 py-1.5 rounded-[10px] bg-[var(--color-primary)] text-[var(--c-on-primary)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isCreatingSub ? 'Adding...' : 'Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingSub(false);
                      setNewSubLabel('');
                    }}
                    className="text-xs text-[var(--color-muted)] hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`${fieldId}-account`}
                className="block text-[13px] font-semibold text-[var(--color-text)] mb-1"
              >
                Account
              </label>
              <select
                id={`${fieldId}-account`}
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="chest-input w-full px-3 py-2 text-sm cursor-pointer"
              >
                {activeAccounts.length > 0 ? (
                  <>
                    {account && !activeAccounts.some((a) => a.name === account) && (
                      <option value={account}>{account}</option>
                    )}
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.name}>
                        {acc.name} ({fromDbAccountType(acc.type)})
                      </option>
                    ))}
                  </>
                ) : (
                  <>
                    {account && !['GCash', 'Maya', 'BPI Savings', 'Cash'].includes(account) && (
                      <option value={account}>{account}</option>
                    )}
                    <option value="GCash">GCash</option>
                    <option value="Maya">Maya</option>
                    <option value="BPI Savings">BPI Savings</option>
                    <option value="Cash">Cash</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${fieldId}-note`}
                className="block text-[13px] font-semibold text-[var(--color-text)] mb-1"
              >
                Note (optional)
              </label>
              <input
                type="text"
                id={`${fieldId}-note`}
                value={note}
                placeholder="e.g. Mang Tootz"
                onChange={(e) => setNote(e.target.value)}
                className="chest-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-3 rounded-[12px] bg-[var(--c-alert-soft)] border border-[var(--c-alert)]/30 text-[var(--c-alert)] text-xs flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="font-medium">{submitError}</span>
              </div>
              <button
                type="button"
                onClick={() => (lastFailedAction === 'delete' ? performDelete() : performSave())}
                disabled={isSubmitting}
                className="px-2.5 py-1 rounded-[8px] bg-[var(--color-danger)] text-[var(--color-on-danger)] font-semibold hover:bg-[var(--color-danger-hover)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          )}

          {isConfirmingDelete ? (
            <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[var(--c-alert)]">
                Delete this expense?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  disabled={isSubmitting}
                  className="sk-raised sk-press px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={performDelete}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-[12px] bg-[var(--color-danger)] hover:bg-[var(--color-danger-hover)] text-[var(--color-on-danger)] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(true)}
                disabled={isSubmitting}
                className="px-3.5 py-2 min-h-[42px] rounded-[12px] text-[13px] font-semibold text-[var(--c-alert)] hover:bg-[var(--c-alert-soft)] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="sk-raised sk-press px-4 py-2 min-h-[42px] text-[13px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="sk-btn px-4 py-2 min-h-[42px] text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save changes</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </StitchDialogContent>
    </StitchDialog>
  );
};
