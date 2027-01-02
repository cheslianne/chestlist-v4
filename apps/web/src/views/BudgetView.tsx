import React, { useMemo, useRef, useState } from 'react';
import {
  AccountWallet,
  CategoryConfig,
  CategoryName,
  Expense,
  ExpenseCategory,
  FinancialHealthOverview,
} from '@chestlist/domain/types';
import { AddExpenseForm } from '../components/AddExpenseForm';
import { CategoryLimitsGrid } from '../components/CategoryLimitsGrid';
import { ExpensesList } from '../components/ExpensesList';
import { DonutChart, DonutSlice } from '../components/DonutChart';
import { BudgetSummary } from '../components/finance/BudgetSummary';
import { MonthlySpendingDialog } from '../components/finance/MonthlySpendingDialog';
import { WeekReceipt } from '../components/finance/WeekReceipt';
import { WeeklyRecapModal } from '../components/WeeklyRecapModal';
import {
  CATEGORY_PASTEL_SWATCHES,
  DEFAULT_CATEGORIES,
  formatManilaDateOffset,
  formatPHP,
  getCurrentWeekRange,
  resolveExpenseCategory,
} from '../api';
import {
  WEEKLY_ALLOWANCE_PRESETS_CENTAVOS,
  expensesInWeek,
  summarizeOtherWeeks,
  type WeekSpending,
} from '@chestlist/domain/budget';
import { getManilaWeekBounds } from '@chestlist/domain/dates';
import { parsePesoToCentavos } from '@chestlist/domain/money';
import { CalendarRange, History, Pencil } from 'lucide-react';
import {
  PhoneFold,
  StitchButton,
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
} from '../components/ui';
import { cn } from '../lib/cn';

interface CategoryWithUsage extends CategoryConfig {
  spentCentavos: number;
  percent: number;
}

interface BudgetViewProps {
  financialHealth: FinancialHealthOverview;
  expenses: Expense[];
  categories?: ExpenseCategory[];
  useSubcategories?: boolean;
  categoryLimits: CategoryWithUsage[];
  accounts?: AccountWallet[];
  onAddExpense: (expense: {
    title: string;
    amountCentavos: number;
    category: CategoryName;
    categoryId?: string;
    subcategoryId?: string | null;
    subcategoryLabel?: string | null;
    categoryConfidence?: number | null;
    subcategoryConfidence?: number | null;
    categoryUserConfirmed?: boolean;
    date: string;
    account?: string;
  }) => Promise<void>;
  onUpdateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onSetWeeklyBudget?: (amountCentavos: number) => Promise<void>;
  onSetCategoryLimit?: (categoryIdOrKey: string, limitCentavos: number) => Promise<void>;
  onRemoveCategoryLimit?: (categoryIdOrKey: string) => Promise<void>;
  onSubcategoryCreated?: () => Promise<void>;
  onOpenManageCategories?: () => void;
  showToast?: (message: string) => void;
}

/** "December 14 to 20", or "December 28 to January 3" across months. */
function weekTitle(date: string): string {
  const { weekStart, weekEnd } = getManilaWeekBounds(date);
  const part = (d: string, withMonth: boolean) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', {
      timeZone: 'UTC',
      day: 'numeric',
      ...(withMonth && { month: 'long' }),
    });
  return `${part(weekStart, true)} to ${part(weekEnd, weekStart.slice(0, 7) !== weekEnd.slice(0, 7))}`;
}

export const BudgetView: React.FC<BudgetViewProps> = ({
  financialHealth,
  expenses: allExpenses,
  categories = DEFAULT_CATEGORIES,
  useSubcategories = true,
  categoryLimits,
  accounts = [],
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onSetWeeklyBudget,
  onSetCategoryLimit,
  onRemoveCategoryLimit,
  onSubcategoryCreated,
  onOpenManageCategories,
  showToast,
}) => {
  const [isRecapOpen, setIsRecapOpen] = useState(false);
  const [isMonthOpen, setIsMonthOpen] = useState(false);
  // Everything on this page is about the current week; Past weeks can open an older one in the list.
  const [openedWeek, setOpenedWeek] = useState<WeekSpending | null>(null);
  const recentHeadingRef = useRef<HTMLHeadingElement>(null);
  const today = formatManilaDateOffset(0);
  const expenses = useMemo(() => expensesInWeek(allExpenses, today), [allExpenses, today]);
  const otherWeeks = useMemo(() => summarizeOtherWeeks(allExpenses, today), [allExpenses, today]);
  const listedExpenses = useMemo(
    () => (openedWeek ? expensesInWeek(allExpenses, openedWeek.weekStart) : expenses),
    [allExpenses, expenses, openedWeek]
  );
  const [chartViewMode, setChartViewMode] = useState<'category' | 'subcategory'>('category');
  const [selectedBreakdownCatId, setSelectedBreakdownCatId] = useState<string>('');
  const [selectedCategoryFilterId, setSelectedCategoryFilterId] = useState<string | null>(null);
  const [isEditingAllowance, setIsEditingAllowance] = useState(false);
  const [allowanceInput, setAllowanceInput] = useState('');
  const [allowanceError, setAllowanceError] = useState<string | null>(null);
  const [isSavingAllowance, setIsSavingAllowance] = useState(false);

  const openAllowanceEditor = () => {
    const currentPesos = financialHealth.weeklyBudgetCentavos / 100;
    setAllowanceInput(
      currentPesos > 0
        ? Number.isInteger(currentPesos)
          ? String(currentPesos)
          : currentPesos.toFixed(2)
        : ''
    );
    setAllowanceError(null);
    setIsEditingAllowance(true);
  };

  const handleSaveAllowance = async (overrideCentavos?: number) => {
    if (!onSetWeeklyBudget) return;
    let nextCentavos: number;
    if (typeof overrideCentavos === 'number') {
      nextCentavos = overrideCentavos;
    } else {
      const cleaned = allowanceInput.replace(/[₱,\s]/g, '').trim();
      if (!cleaned) {
        setAllowanceError('Enter your weekly allowance amount (for example, 1500).');
        return;
      }
      if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
        setAllowanceError('Use numbers only (for example, 1500 or 1500.50).');
        return;
      }
      nextCentavos = parsePesoToCentavos(cleaned);
      if (nextCentavos <= 0) {
        setAllowanceError('Allowance must be greater than ₱0, or choose "Remove cap".');
        return;
      }
    }

    setIsSavingAllowance(true);
    setAllowanceError(null);
    try {
      await onSetWeeklyBudget(nextCentavos);
      setIsEditingAllowance(false);
    } catch {
      setAllowanceError('Could not save your allowance right now. Please try again.');
    } finally {
      setIsSavingAllowance(false);
    }
  };

  const activeCategories = useMemo(() => categories.filter((c) => !c.isArchived), [categories]);

  const totalSpentCentavos = financialHealth.budgetSpentCentavos;

  // Group expenses by primary category using dynamic categories + fallback resolution
  const primaryCategoryTotals = useMemo(() => {
    const map = new Map<
      string,
      { cat: { id: string; label: string; icon: string; color: string }; amountCentavos: number }
    >();

    for (const e of expenses) {
      const matched =
        categories.find(
          (c) =>
            (e.categoryId && c.id === e.categoryId) ||
            c.label.toLowerCase() === e.category.toLowerCase() ||
            c.key.toLowerCase() === e.category.toLowerCase()
        ) || resolveExpenseCategory(e.category, e.categoryId);

      const key = matched.id;
      const existing = map.get(key);
      if (existing) {
        existing.amountCentavos += e.amountCentavos;
      } else {
        map.set(key, {
          cat: {
            id: matched.id,
            label: matched.label,
            icon: matched.icon || '📦',
            color: matched.color || '#D3D3D8',
          },
          amountCentavos: e.amountCentavos,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.amountCentavos - a.amountCentavos);
  }, [expenses, categories]);

  const effectiveBreakdownCatId = useMemo(() => {
    if (selectedBreakdownCatId && activeCategories.some((c) => c.id === selectedBreakdownCatId)) {
      return selectedBreakdownCatId;
    }
    if (primaryCategoryTotals.length > 0) {
      return primaryCategoryTotals[0].cat.id;
    }
    return activeCategories[0]?.id || '';
  }, [selectedBreakdownCatId, activeCategories, primaryCategoryTotals]);

  const effectiveChartMode = useSubcategories ? chartViewMode : 'category';

  const { donutSlices, chartTotalCentavos } = useMemo<{
    donutSlices: DonutSlice[];
    chartTotalCentavos: number;
  }>(() => {
    if (effectiveChartMode === 'category') {
      const slices: DonutSlice[] = primaryCategoryTotals.map(({ cat, amountCentavos }) => ({
        category: cat.label,
        categoryId: cat.id,
        icon: cat.icon,
        amountCentavos,
        percentage:
          totalSpentCentavos > 0 ? Math.round((amountCentavos / totalSpentCentavos) * 100) : 0,
        color: cat.color,
      }));
      return { donutSlices: slices, chartTotalCentavos: totalSpentCentavos };
    }

    // Subcategory breakdown for selected primary category
    const chosenCat =
      categories.find((c) => c.id === effectiveBreakdownCatId) ||
      activeCategories[0] ||
      DEFAULT_CATEGORIES[0];

    const matchingExpenses = expenses.filter((e) => {
      const matched =
        categories.find(
          (c) =>
            (e.categoryId && c.id === e.categoryId) ||
            c.label.toLowerCase() === e.category.toLowerCase() ||
            c.key.toLowerCase() === e.category.toLowerCase()
        ) || resolveExpenseCategory(e.category, e.categoryId);
      return matched.id === chosenCat.id;
    });

    const catTotal = matchingExpenses.reduce((sum, e) => sum + e.amountCentavos, 0);
    const subTotals = new Map<string, number>();
    for (const e of matchingExpenses) {
      const subName = e.subcategoryLabel?.trim() || 'No subcategory';
      subTotals.set(subName, (subTotals.get(subName) || 0) + e.amountCentavos);
    }

    const slices: DonutSlice[] = Array.from(subTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([subName, amountCentavos], idx) => ({
        category: subName,
        amountCentavos,
        percentage: catTotal > 0 ? Math.round((amountCentavos / catTotal) * 100) : 0,
        color:
          idx === 0
            ? chosenCat.color
            : CATEGORY_PASTEL_SWATCHES[(idx + 2) % CATEGORY_PASTEL_SWATCHES.length],
      }));

    return { donutSlices: slices, chartTotalCentavos: catTotal };
  }, [
    effectiveChartMode,
    primaryCategoryTotals,
    totalSpentCentavos,
    categories,
    activeCategories,
    effectiveBreakdownCatId,
    expenses,
  ]);

  const breakdownCategories = useMemo(() => {
    const withSpending = primaryCategoryTotals.map((p) => ({
      id: p.cat.id,
      label: p.cat.label,
      icon: p.cat.icon,
    }));
    const withSpendingIds = new Set(withSpending.map((c) => c.id));
    const remaining = activeCategories
      .filter((c) => !withSpendingIds.has(c.id))
      .map((c) => ({ id: c.id, label: c.label, icon: c.icon }));
    return [...withSpending, ...remaining];
  }, [primaryCategoryTotals, activeCategories]);

  const activeCategoryFilter = useMemo(() => {
    if (!selectedCategoryFilterId) return null;
    const fromTotals = primaryCategoryTotals.find((p) => p.cat.id === selectedCategoryFilterId);
    if (fromTotals) {
      return {
        id: fromTotals.cat.id,
        label: fromTotals.cat.label,
        icon: fromTotals.cat.icon,
      };
    }
    const fromAll = categories.find((c) => c.id === selectedCategoryFilterId);
    if (fromAll) {
      return { id: fromAll.id, label: fromAll.label, icon: fromAll.icon };
    }
    return null;
  }, [selectedCategoryFilterId, primaryCategoryTotals, categories]);

  const {
    hasWeeklyBudget,
    rawSpentPercent,
    isOverBudget,
    overAmountCentavos,
    daysLeftInWeek,
    dailySafeSpendCentavos,
  } = useMemo(() => {
    const budget = financialHealth.weeklyBudgetCentavos;
    const spent = financialHealth.budgetSpentCentavos;
    const left = financialHealth.budgetLeftCentavos;
    const hasBudget = budget > 0;
    const rawPct = hasBudget ? Math.round((spent / budget) * 100) : 0;
    const over = hasBudget && (left < 0 || spent > budget);
    const overAmt = over ? Math.max(0, spent - budget) : 0;

    // Days left in the current Mon–Sun week (inclusive of today)
    const weekDays = getCurrentWeekRange().days;
    const todayIdx = weekDays.findIndex((d) => d.dateStr === today);
    const daysLeft = todayIdx >= 0 ? Math.max(1, 7 - todayIdx) : 1;
    const safePerDay = hasBudget && left > 0 ? Math.floor(left / daysLeft) : 0;

    return {
      hasWeeklyBudget: hasBudget,
      rawSpentPercent: rawPct,
      isOverBudget: over,
      overAmountCentavos: overAmt,
      daysLeftInWeek: daysLeft,
      dailySafeSpendCentavos: safePerDay,
    };
  }, [
    financialHealth.weeklyBudgetCentavos,
    financialHealth.budgetSpentCentavos,
    financialHealth.budgetLeftCentavos,
    today,
  ]);

  const previewAllowanceCentavos = useMemo(() => {
    const cleaned = allowanceInput.replace(/[₱,\s]/g, '').trim();
    if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return 0;
    return parsePesoToCentavos(cleaned);
  }, [allowanceInput]);

  return (
    <div className="at-stack at-stack--pair">
      <div className="at-wide">
        <BudgetSummary
          title={weekTitle(today)}
          actions={
            <>
              {onSetWeeklyBudget && (
                <StitchButton
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  onClick={openAllowanceEditor}
                >
                  <Pencil className="h-4 w-4 max-sm:hidden" strokeWidth={1.75} aria-hidden="true" />
                  {hasWeeklyBudget ? 'Edit allowance' : 'Set allowance'}
                </StitchButton>
              )}
              <StitchButton
                variant="ghost"
                size="sm"
                className="px-2"
                onClick={() => setIsRecapOpen(true)}
              >
                <History className="h-4 w-4 max-sm:hidden" strokeWidth={1.75} aria-hidden="true" />
                Past weeks
              </StitchButton>
              <StitchButton
                variant="ghost"
                size="sm"
                className="px-2"
                onClick={() => setIsMonthOpen(true)}
              >
                <CalendarRange
                  className="h-4 w-4 max-sm:hidden"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                By month
              </StitchButton>
            </>
          }
          weeklyBudgetCentavos={financialHealth.weeklyBudgetCentavos}
          spentCentavos={financialHealth.budgetSpentCentavos}
          leftCentavos={financialHealth.budgetLeftCentavos}
          isOver={isOverBudget}
          overCentavos={overAmountCentavos}
          spentPercent={rawSpentPercent}
          safePerDayCentavos={dailySafeSpendCentavos}
          daysLeft={daysLeftInWeek}
          expenses={expenses}
          categories={categories}
          today={today}
        />
      </div>

      <div className="sk-card at-card">
        <h2 className="chest-section-title mb-3">What I bought</h2>
        <AddExpenseForm
          categories={categories}
          useSubcategories={useSubcategories}
          accounts={accounts}
          onExpenseAdded={onAddExpense}
          onSubcategoryCreated={onSubcategoryCreated}
          onCategoriesChanged={onSubcategoryCreated}
          onOpenManageCategories={onOpenManageCategories}
          showToast={showToast}
        />

        <section aria-labelledby="recent-expenses-heading" className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3
              id="recent-expenses-heading"
              ref={recentHeadingRef}
              tabIndex={-1}
              className={cn(
                'chest-section-title scroll-mt-20 outline-none',
                !openedWeek && 'sr-only'
              )}
            >
              {openedWeek ? weekTitle(openedWeek.weekStart) : 'This week’s expenses'}
            </h3>
            {openedWeek && (
              <StitchButton size="sm" variant="outlined" onClick={() => setOpenedWeek(null)}>
                Back to this week
              </StitchButton>
            )}
          </div>

          <ExpensesList
            key={openedWeek?.weekStart ?? 'this-week'}
            expenses={listedExpenses}
            weekLabel={openedWeek ? 'that week' : 'this week'}
            categories={categories}
            useSubcategories={useSubcategories}
            accounts={accounts}
            activeCategoryFilter={activeCategoryFilter}
            onClearCategoryFilter={() => setSelectedCategoryFilterId(null)}
            onUpdateExpense={onUpdateExpense}
            onDeleteExpense={onDeleteExpense}
            onSubcategoryCreated={onSubcategoryCreated}
          />
        </section>
      </div>

      <div className="at-stack">
        <div className="sk-card at-card">
          <CategoryLimitsGrid
            categories={categoryLimits}
            onSetLimit={onSetCategoryLimit}
            onRemoveLimit={onRemoveCategoryLimit}
          />
        </div>

        <section aria-labelledby="spending-breakdown-heading" className="sk-card at-card">
          <h3 id="spending-breakdown-heading" className="chest-section-title mb-4">
            Where it went
          </h3>
          <PhoneFold label="Show the chart" kind="more">
            <DonutChart
              slices={donutSlices}
              totalCentavos={chartTotalCentavos}
              viewMode={useSubcategories ? effectiveChartMode : undefined}
              onViewModeChange={useSubcategories ? setChartViewMode : undefined}
              breakdownCategories={breakdownCategories}
              selectedBreakdownCategoryId={effectiveBreakdownCatId}
              onSelectBreakdownCategory={setSelectedBreakdownCatId}
              selectedCategoryId={selectedCategoryFilterId}
              onSelectCategory={setSelectedCategoryFilterId}
              emptyText={
                effectiveChartMode === 'subcategory'
                  ? 'No expenses in this category yet this week.'
                  : 'No expenses this week.'
              }
            />
          </PhoneFold>
        </section>
        <PhoneFold label="This week’s receipt" kind="more">
          <WeekReceipt
            expenses={expenses}
            weekRangeLabel={financialHealth.weekRangeLabel}
            spentCentavos={financialHealth.budgetSpentCentavos}
            weeklyBudgetCentavos={financialHealth.weeklyBudgetCentavos}
            leftCentavos={financialHealth.budgetLeftCentavos}
            isOver={isOverBudget}
            overCentavos={overAmountCentavos}
          />
        </PhoneFold>
      </div>

      <StitchDialog
        open={isEditingAllowance && Boolean(onSetWeeklyBudget)}
        onOpenChange={(open) => !isSavingAllowance && setIsEditingAllowance(open)}
      >
        <StitchDialogContent className="w-[min(92vw,440px)]">
          <StitchDialogTitle className="chest-section-title">Weekly allowance</StitchDialogTitle>
          <StitchDialogDescription className="mt-1 text-[14px] font-medium text-[var(--c-muted)]">
            What you can spend from Monday to Sunday.
          </StitchDialogDescription>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveAllowance();
            }}
            className="mt-5"
          >
            <label
              htmlFor="weekly-allowance"
              className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
            >
              Amount
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[22px] font-medium text-[var(--c-muted)]"
              >
                ₱
              </span>
              <input
                id="weekly-allowance"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={allowanceInput}
                onChange={(e) => {
                  setAllowanceInput(e.target.value);
                  if (allowanceError) setAllowanceError(null);
                }}
                placeholder="1500"
                aria-invalid={allowanceError ? 'true' : 'false'}
                aria-describedby={
                  allowanceError ? 'weekly-allowance-error' : 'weekly-allowance-hint'
                }
                className="chest-input min-h-[56px] w-full py-2 pl-10 pr-4 text-[24px] font-semibold tracking-[-0.02em] tabular"
              />
            </div>
            {allowanceError && (
              <p
                id="weekly-allowance-error"
                className="mt-2 text-[13px] font-semibold text-[var(--c-alert)]"
                role="alert"
              >
                {allowanceError}
              </p>
            )}

            <div role="group" aria-label="Common amounts" className="mt-3 flex flex-wrap gap-2">
              {WEEKLY_ALLOWANCE_PRESETS_CENTAVOS.map((presetCentavos) => {
                const isSelected = previewAllowanceCentavos === presetCentavos;
                return (
                  <button
                    key={presetCentavos}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setAllowanceInput(String(presetCentavos / 100));
                      setAllowanceError(null);
                    }}
                    className={cn(
                      'min-h-9 cursor-pointer rounded-full px-3.5 text-[13px] font-semibold transition-colors tabular pointer-coarse:min-h-11',
                      isSelected
                        ? 'bg-[var(--c-primary-btn)] text-[var(--c-on-primary)]'
                        : 'bg-[var(--c-soft)] text-[var(--c-tertiary)] hover:bg-[var(--c-primary-soft)]'
                    )}
                  >
                    {formatPHP(presetCentavos)}
                  </button>
                );
              })}
            </div>

            <p
              id="weekly-allowance-hint"
              className="mt-4 min-h-[42px] text-[14px] font-medium text-[var(--c-muted)] tabular"
            >
              {previewAllowanceCentavos > 0 && (
                <>
                  About {formatPHP(Math.round(previewAllowanceCentavos / 7))} a day.{' '}
                  {previewAllowanceCentavos >= financialHealth.budgetSpentCentavos
                    ? `You would have ${formatPHP(previewAllowanceCentavos - financialHealth.budgetSpentCentavos)} left this week.`
                    : `You have already spent ${formatPHP(financialHealth.budgetSpentCentavos - previewAllowanceCentavos)} more than this.`}
                </>
              )}
            </p>

            <div className="mt-4 flex items-center gap-2 max-sm:flex-col-reverse max-sm:items-stretch">
              {hasWeeklyBudget && (
                <StitchButton
                  variant="ghost"
                  disabled={isSavingAllowance}
                  onClick={() => void handleSaveAllowance(0)}
                  className="sm:mr-auto"
                >
                  Remove allowance
                </StitchButton>
              )}
              <StitchButton
                variant="outlined"
                disabled={isSavingAllowance}
                onClick={() => setIsEditingAllowance(false)}
                className="sm:ml-auto"
              >
                Cancel
              </StitchButton>
              <StitchButton type="submit" disabled={isSavingAllowance}>
                {isSavingAllowance ? 'Saving…' : 'Save allowance'}
              </StitchButton>
            </div>
          </form>
        </StitchDialogContent>
      </StitchDialog>

      <MonthlySpendingDialog
        isOpen={isMonthOpen}
        onClose={() => setIsMonthOpen(false)}
        expenses={allExpenses}
        categories={categories}
        today={today}
      />

      {/* Weekly Recap Modal */}
      <WeeklyRecapModal
        isOpen={isRecapOpen}
        onClose={() => setIsRecapOpen(false)}
        totalSpentCentavos={financialHealth.budgetSpentCentavos}
        allAccountsTotalCentavos={financialHealth.allAccountsTotalCentavos}
        weeklyBudgetCentavos={financialHealth.weeklyBudgetCentavos}
        weekRangeLabel={financialHealth.weekRangeLabel}
        otherWeeks={otherWeeks}
        onOpenWeek={(week) => {
          setIsRecapOpen(false);
          setSelectedCategoryFilterId(null);
          setOpenedWeek(week);
          window.setTimeout(() => {
            recentHeadingRef.current?.scrollIntoView({ block: 'start' });
            recentHeadingRef.current?.focus({ preventScroll: true });
          }, 0);
        }}
      />
    </div>
  );
};
