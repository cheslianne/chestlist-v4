import React, { useMemo, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  formatManilaDateOffset,
  formatPHP,
  getUserSafeErrorMessage,
} from '../api';
import { AccountWallet, Expense, ExpenseCategory } from '@chestlist/domain/types';
import { EditExpenseModal } from './EditExpenseModal';
import { StitchButton } from './ui/Button';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { AlertCircle, Pencil, Search, Trash2, X } from 'lucide-react';
import { categoryOf } from './finance/expenseCategory';
import { ConfirmDialog } from './ui/Dialog';
import { CategoryMedallion, ClayMedallion } from './ui';

interface ExpensesListProps {
  expenses: Expense[];
  /** Which week the list shows, for the empty and search text. */
  weekLabel?: 'this week' | 'that week';
  categories?: ExpenseCategory[];
  useSubcategories?: boolean;
  accounts?: AccountWallet[];
  activeCategoryFilter?: { id: string; label: string; icon?: string } | null;
  onClearCategoryFilter?: () => void;
  onUpdateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onSubcategoryCreated?: () => Promise<void>;
}

export const ExpensesList: React.FC<ExpensesListProps> = ({
  expenses,
  weekLabel = 'this week',
  categories = DEFAULT_CATEGORIES,
  useSubcategories = true,
  accounts = [],
  activeCategoryFilter = null,
  onClearCategoryFilter,
  onUpdateExpense,
  onDeleteExpense,
  onSubcategoryCreated,
}) => {
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<{ id: string; message: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const closeSearch = () => {
    setSearchQuery('');
    setSearchOpen(false);
  };
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [showAllDays, setShowAllDays] = useState(false);

  const performDelete = async (id: string) => {
    try {
      setIsDeleting(true);
      setDeleteError(null);
      await onDeleteExpense(id);
      setDeletingExpense(null);
    } catch (err) {
      console.error('[Chestlist][ExpensesList][deleteExpense]', err);
      setDeletingExpense(null);
      setDeleteError({
        id,
        message: getUserSafeErrorMessage(err),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const resolveMatchedCategory = (item: Expense) => categoryOf(item, categories);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      const matchedCat = resolveMatchedCategory(item);
      if (activeCategoryFilter && matchedCat.id !== activeCategoryFilter.id) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        item.title,
        matchedCat.label,
        item.subcategoryLabel || '',
        item.account || '',
        item.note || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [expenses, categories, activeCategoryFilter, normalizedQuery]);

  // Group expenses by local Asia/Manila day (fixes UTC midnight–8am drift)
  const todayStr = formatManilaDateOffset(0);
  const yesterdayStr = formatManilaDateOffset(-1);

  const groups = useMemo(() => {
    const result: { label: string; date: string; items: Expense[] }[] = [];

    filteredExpenses.forEach((item) => {
      let groupLabel = item.date;
      if (item.date === todayStr) {
        groupLabel = 'Today';
      } else if (item.date === yesterdayStr) {
        groupLabel = 'Yesterday';
      } else {
        try {
          const [y, m, d] = item.date.split('-').map(Number);
          const dt = new Date(y, m - 1, d);
          groupLabel = dt.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          });
        } catch {
          groupLabel = item.date;
        }
      }

      const existingGroup = result.find((g) => g.date === item.date);
      if (existingGroup) {
        existingGroup.items.push(item);
      } else {
        result.push({ label: groupLabel, date: item.date, items: [item] });
      }
    });

    // The list arrives in the order it was typed in, so a backdated expense must move to its own day.
    return result.sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredExpenses, todayStr, yesterdayStr]);

  const hasActiveFilters = Boolean(normalizedQuery || activeCategoryFilter);
  // Phones show the latest two days first; a search or category filter always shows every match.
  const shownGroups = isPhone && !showAllDays && !hasActiveFilters ? groups.slice(0, 2) : groups;
  const hiddenDays = groups.length - shownGroups.length;

  if (expenses.length === 0) {
    return (
      <div className="flex flex-col items-center px-4 py-8 text-center">
        <ClayMedallion icon="wallet" size={72} />
        <h3 className="chest-section-title mt-3">No expenses {weekLabel}</h3>
        <p className="mt-1 max-w-sm text-[14px] font-medium text-[var(--c-muted)]">
          Add your first purchase, meal or commute above and it shows up here by day.
        </p>
      </div>
    );
  }

  const metaOf = (item: Expense, label: string) =>
    [label, useSubcategories !== false ? item.subcategoryLabel : null, item.account]
      .filter(Boolean)
      .join(', ');

  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-center gap-2">
        {searchOpen ? (
          <div className="relative min-w-0 flex-1">
            <label htmlFor="expenses-search" className="sr-only">
              Search expenses from {weekLabel}
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--c-muted)]"
              aria-hidden="true"
            />
            <input
              id="expenses-search"
              type="text"
              role="searchbox"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && closeSearch()}
              placeholder="Search expenses"
              className="chest-input min-h-11 w-full pl-10 pr-11 text-[15px] font-medium"
            />
            <button
              type="button"
              onClick={closeSearch}
              aria-label="Close expense search"
              className="chest-icon-action absolute right-0 top-1/2 -translate-y-1/2"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <p className="mr-auto text-[14px] font-medium text-[var(--c-muted)] tabular">
              {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'} {weekLabel}
            </p>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search expenses"
              title="Search expenses"
              className="chest-icon-action"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        )}

        {activeCategoryFilter && (
          <button
            type="button"
            onClick={onClearCategoryFilter}
            aria-label={`Showing ${activeCategoryFilter.label} only. Show every category`}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 px-1 text-[14px] font-semibold text-[var(--c-tertiary)] pointer-coarse:min-h-11"
          >
            <span className="at-note">{activeCategoryFilter.label} only</span>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {deleteError && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--c-alert)]/30 bg-[var(--c-alert-soft)] p-3 text-[13px] text-[var(--c-alert)]"
        >
          <span className="flex min-w-0 items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {deleteError.message}
          </span>
          <StitchButton size="sm" variant="outlined" onClick={() => performDelete(deleteError.id)}>
            Retry
          </StitchButton>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="px-4 py-10 text-center" role="status">
          <p className="text-[15px] font-semibold text-[var(--c-tertiary)]">No matching expenses</p>
          <p className="mt-1 text-[14px] font-medium text-[var(--c-muted)]">
            {normalizedQuery && activeCategoryFilter
              ? `Nothing in ${activeCategoryFilter.label} matches "${searchQuery.trim()}".`
              : normalizedQuery
                ? `Nothing matches "${searchQuery.trim()}".`
                : `Nothing under ${activeCategoryFilter?.label} ${weekLabel}.`}
          </p>
          <StitchButton
            variant="outlined"
            size="sm"
            className="mt-3"
            onClick={() => {
              closeSearch();
              onClearCategoryFilter?.();
            }}
          >
            Clear filters
          </StitchButton>
        </div>
      ) : (
        <table className="chest-ledger">
          <caption className="sr-only">Expenses from {weekLabel}, newest day first</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="chest-ledger__num">
                Amount
              </th>
              {!isPhone && (
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          {shownGroups.map((group) => (
            <tbody key={group.date}>
              <tr className="chest-ledger__day">
                <th scope="rowgroup" className="text-start">
                  {group.label}
                </th>
                <td className="chest-ledger__num">
                  <span className="sr-only">Day total </span>
                  {formatPHP(group.items.reduce((sum, item) => sum + item.amountCentavos, 0))}
                </td>
                {!isPhone && <td />}
              </tr>
              {group.items.map((item) => {
                const cat = resolveMatchedCategory(item);
                const details = (
                  <>
                    <CategoryMedallion
                      icon={cat.icon}
                      name={
                        item.subcategoryLabel === 'Groceries' ? item.subcategoryLabel : cat.label
                      }
                      color={cat.color}
                      size={38}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-medium leading-snug text-[var(--c-tertiary)]">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-[var(--c-muted)]">
                        {metaOf(item, cat.label)}
                        {item.note && (
                          <span className="block font-hand text-[15px] leading-snug">
                            {item.note}
                          </span>
                        )}
                      </span>
                    </span>
                  </>
                );
                const amount = (
                  <span className="text-[15px] font-semibold text-[var(--c-tertiary)] tabular">
                    {formatPHP(item.amountCentavos)}
                  </span>
                );

                return isPhone ? (
                  <tr key={item.id} className="chest-ledger__row">
                    <td colSpan={2} className="!py-0">
                      <button
                        type="button"
                        onClick={() => setEditingExpense(item)}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-[6px] py-2 text-left"
                      >
                        {details}
                        {amount}
                        <span className="sr-only">Edit</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  <tr key={item.id} className="chest-ledger__row">
                    <td>
                      <span className="flex items-center gap-3">{details}</span>
                    </td>
                    <td className="chest-ledger__num">{amount}</td>
                    <td className="w-[1%] whitespace-nowrap !pl-2">
                      <button
                        type="button"
                        onClick={() => setEditingExpense(item)}
                        className="chest-icon-action"
                        aria-label={`Edit ${item.title}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tone="danger"
                        onClick={() => setDeletingExpense(item)}
                        className="chest-icon-action"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      )}

      {hiddenDays > 0 && (
        <StitchButton
          variant="outlined"
          className="mt-3 w-full"
          onClick={() => setShowAllDays(true)}
        >
          Show {hiddenDays} earlier {hiddenDays === 1 ? 'day' : 'days'}
        </StitchButton>
      )}

      {editingExpense && (
        <EditExpenseModal
          expense={editingExpense}
          categories={categories}
          useSubcategories={useSubcategories}
          accounts={accounts}
          isOpen={true}
          onClose={() => setEditingExpense(null)}
          onSave={onUpdateExpense}
          onDelete={onDeleteExpense}
          onSubcategoryCreated={onSubcategoryCreated}
        />
      )}

      <ConfirmDialog
        open={deletingExpense !== null}
        onOpenChange={(open) => !open && setDeletingExpense(null)}
        title="Delete this expense?"
        description={
          deletingExpense &&
          `“${deletingExpense.title}” (${formatPHP(deletingExpense.amountCentavos)}) leaves your budget, and your account balance is updated.`
        }
        confirmLabel="Delete expense"
        busy={isDeleting}
        onConfirm={() => deletingExpense && void performDelete(deletingExpense.id)}
      />
    </div>
  );
};
