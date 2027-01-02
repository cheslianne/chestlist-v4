/**
 * Pure weekly budget and unified 80%/100% category alert calculators (ADR-003, R-6 to R-11).
 */

import { getManilaWeekBounds } from './dates';

export const CATEGORY_WARNING_THRESHOLD_PERCENT = 80;
export const CATEGORY_OVER_THRESHOLD_PERCENT = 100;
export const MAX_WEEKLY_ALLOWANCE_CENTAVOS = 10_000_000_000; // ₱100,000,000 safety ceiling

export const WEEKLY_ALLOWANCE_PRESETS_CENTAVOS = [
  50000, // ₱500
  100000, // ₱1,000
  150000, // ₱1,500
  200000, // ₱2,000
  300000, // ₱3,000
  500000, // ₱5,000
] as const;

export function sanitizeWeeklyAllowanceCentavos(amountCentavos: number): number {
  if (!Number.isFinite(amountCentavos) || amountCentavos <= 0) {
    return 0;
  }
  return Math.min(MAX_WEEKLY_ALLOWANCE_CENTAVOS, Math.round(amountCentavos));
}

export type CategoryAlertStatus = 'none' | 'normal' | 'near' | 'over';

export function computeCategoryLimitUsage(
  spentCentavos: number,
  limitCentavos: number
): {
  percent: number;
  status: CategoryAlertStatus;
  badgeLabel: string | null;
} {
  const spent = Math.max(0, Math.trunc(spentCentavos));
  const limit = Math.max(0, Math.trunc(limitCentavos));

  if (limit <= 0) {
    return { percent: 0, status: 'none', badgeLabel: null };
  }

  const percent = Math.round((spent / limit) * 100);
  if (percent >= CATEGORY_OVER_THRESHOLD_PERCENT) {
    return { percent, status: 'over', badgeLabel: 'Lampas na' };
  }
  if (percent >= CATEGORY_WARNING_THRESHOLD_PERCENT) {
    return { percent, status: 'near', badgeLabel: 'Malapit na' };
  }
  return { percent, status: 'normal', badgeLabel: null };
}

export function isCategoryNearOrOverLimit(spentCentavos: number, limitCentavos: number): boolean {
  const { status } = computeCategoryLimitUsage(spentCentavos, limitCentavos);
  return status === 'near' || status === 'over';
}

export function computeWeeklyBudgetSummary(
  weeklyBudgetCentavos: number,
  spentCentavos: number
): {
  weeklyBudgetCentavos: number;
  spentCentavos: number;
  leftCentavos: number;
  percentUsed: number;
  isOverBudget: boolean;
} {
  const budget = Math.max(0, Math.trunc(weeklyBudgetCentavos));
  const spent = Math.max(0, Math.trunc(spentCentavos));
  const leftCentavos = budget - spent;
  const percentUsed = budget > 0 ? Math.round((spent / budget) * 100) : 0;

  return {
    weeklyBudgetCentavos: budget,
    spentCentavos: spent,
    leftCentavos,
    percentUsed,
    isOverBudget: leftCentavos < 0,
  };
}

interface DatedAmount {
  date: string; // YYYY-MM-DD, Asia/Manila
  amountCentavos: number;
}

/** Expenses in the Monday–Sunday week that holds `day`. The weekly budget counts only these (R-6). */
export function expensesInWeek<T extends DatedAmount>(expenses: readonly T[], day: string): T[] {
  const { weekStart, weekEnd } = getManilaWeekBounds(day);
  return expenses.filter((e) => e.date >= weekStart && e.date <= weekEnd);
}

export interface WeekSpending {
  weekStart: string;
  weekEnd: string;
  spentCentavos: number;
  count: number;
}

/** Totals for every week with expenses except the one that holds `today`, newest first. */
export function summarizeOtherWeeks(
  expenses: readonly DatedAmount[],
  today: string
): WeekSpending[] {
  const currentWeekStart = getManilaWeekBounds(today).weekStart;
  const weeks = new Map<string, WeekSpending>();
  for (const e of expenses) {
    const { weekStart, weekEnd } = getManilaWeekBounds(e.date);
    if (weekStart === currentWeekStart) continue;
    const week = weeks.get(weekStart) ?? { weekStart, weekEnd, spentCentavos: 0, count: 0 };
    week.spentCentavos += e.amountCentavos;
    week.count += 1;
    weeks.set(weekStart, week);
  }
  return [...weeks.values()].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

/** `month` and the result are `YYYY-MM`. */
export function shiftMonthKey(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number);
  const index = year * 12 + (m - 1) + Math.trunc(by);
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export interface MonthComparison<T> {
  expenses: T[];
  spentCentavos: number;
  previousMonth: string;
  /** Last month's expenses, cut at the same day while `month` is still running. */
  previousExpenses: T[];
  previousSpentCentavos: number;
  /** All of last month, for a month that is still running. */
  previousTotalCentavos: number;
  /** Day of the month both sides are counted to, or null when both months are complete. */
  throughDay: number | null;
}

/** One calendar month against the month before it. A running month is compared day for day. */
export function compareMonthSpending<T extends DatedAmount>(
  all: readonly T[],
  month: string,
  today: string
): MonthComparison<T> {
  const throughDay = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : null;
  const previousMonth = shiftMonthKey(month, -1);
  const pick = (key: string, lastDay = throughDay) =>
    all.filter(
      (e) =>
        e.date.slice(0, 7) === key && (lastDay === null || Number(e.date.slice(8, 10)) <= lastDay)
    );
  const sum = (list: readonly T[]) => list.reduce((s, e) => s + e.amountCentavos, 0);
  const expenses = pick(month);
  const previousExpenses = pick(previousMonth);
  return {
    expenses,
    spentCentavos: sum(expenses),
    previousMonth,
    previousExpenses,
    previousSpentCentavos: sum(previousExpenses),
    previousTotalCentavos: sum(pick(previousMonth, null)),
    throughDay,
  };
}

/**
 * How much of a Monday–Sunday allowance an even week would have used by the end of day
 * `dayNumber` (1 = Monday, 7 = Sunday). Integer centavos (R-1).
 */
export function evenPaceCentavos(weeklyBudgetCentavos: number, dayNumber: number): number {
  const budget = Math.max(0, Math.trunc(weeklyBudgetCentavos));
  const day = Math.min(7, Math.max(1, Math.trunc(dayNumber)));
  return Math.floor((budget * day) / 7);
}

export type BudgetPace = 'none' | 'on-pace' | 'fast' | 'tight' | 'over';

/** The one status every weekly budget badge shows: over, 80% used, faster than an even week, or on pace. */
export function budgetPace(
  weeklyBudgetCentavos: number,
  spentCentavos: number,
  dayNumber: number
): BudgetPace {
  const {
    weeklyBudgetCentavos: budget,
    spentCentavos: spent,
    percentUsed,
    isOverBudget,
  } = computeWeeklyBudgetSummary(weeklyBudgetCentavos, spentCentavos);
  if (budget <= 0) return 'none';
  if (isOverBudget) return 'over';
  if (percentUsed >= CATEGORY_WARNING_THRESHOLD_PERCENT) return 'tight';
  return spent > evenPaceCentavos(budget, dayNumber) ? 'fast' : 'on-pace';
}

export const BUDGET_PACE_LABEL: Record<Exclude<BudgetPace, 'none'>, string> = {
  'on-pace': 'On pace',
  fast: 'Spending fast',
  tight: 'Getting tight',
  over: 'Over budget',
};
