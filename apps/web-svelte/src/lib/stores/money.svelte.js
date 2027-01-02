import { budgetPace, computeWeeklyBudgetSummary, expensesInWeek } from '@chestlist/domain/budget';
import { diffCalendarDays, getManilaWeekBounds } from '@chestlist/domain/dates';
import { sumCentavos } from '@chestlist/domain/money';
import * as accountsApi from '../api/accounts.js';
import * as categoriesApi from '../api/categories.js';
import { forgetSuggestions, normalizeText } from '../api/categorize.js';
import { saveMoney } from '../api/client.js';
import { awardStars } from '../api/companion.js';
import * as debtsApi from '../api/debts.js';
import * as expensesApi from '../api/expenses.js';
import * as savingsApi from '../api/savings.js';
import { READ, updateProfile } from '../api/tables.js';
import { errorMessage } from '../errors.js';
import { buildCategories, readLimits, resolveCategory } from '../finance/categories.js';
import { saveLastAccountId } from '../finance/last-account.js';
import { buildAccounts, buildDebts, buildExpenses, buildGoals } from '../finance/ledger.js';
import { clock } from './clock.svelte.js';

const NO_ROWS = {
  profile: null,
  accounts: [],
  transactions: [],
  goals: [],
  deposits: [],
  debts: [],
  payments: [],
  categories: [],
  subcategories: [],
  rules: [],
};

/** Built-in categories are shared by everyone, so putting one away is a choice of this device. */
const hiddenKey = (userId) => `chestlist_fb_hidden_categories_${userId}`;

function readHidden(userId) {
  try {
    return JSON.parse(window.localStorage.getItem(hiddenKey(userId))) ?? [];
  } catch {
    return [];
  }
}

/**
 * Everything about money. The rows are kept as they are in the database, and every total is worked
 * out from them, so two places can never disagree.
 */
class Money {
  #rows = $state.raw(NO_ROWS);
  #hidden = $state.raw([]);
  #userId = null;
  /** status: 'idle' | 'loading' | 'ready' | 'failed' */
  status = $state('idle');
  error = $state(null);

  categories = $derived(
    buildCategories(this.#rows.categories, this.#rows.subcategories, this.#hidden)
  );
  activeCategories = $derived(this.categories.filter((c) => !c.isArchived));
  accounts = $derived(buildAccounts(this.#rows.accounts, this.#rows.transactions, clock.today));
  activeAccounts = $derived(this.accounts.filter((a) => !a.isArchived));
  expenses = $derived(buildExpenses(this.#rows.transactions, this.categories, this.#rows.accounts));
  goals = $derived(buildGoals(this.#rows.goals, this.#rows.deposits, clock.today));
  debts = $derived(buildDebts(this.#rows.debts, this.#rows.payments, clock.today));
  activeDebts = $derived(
    this.debts.filter((d) => !d.isArchived).sort((a, b) => a.daysLeft - b.daysLeft)
  );

  weeklyBudgetCentavos = $derived(
    Math.max(0, Math.trunc(Number(this.#rows.profile?.weekly_budget_centavos) || 0))
  );
  limits = $derived(readLimits(this.#rows.profile?.category_limits, this.categories));
  useSubcategories = $derived(this.#rows.profile?.use_subcategories !== false);
  rules = $derived(
    this.#rows.rules.map((row) => ({
      id: row.id,
      keyword: row.keyword,
      categoryId: row.category_id,
      subcategoryId: row.subcategory_id,
    }))
  );
  references = $derived([
    ...(this.#rows.profile?.recorded_reference_numbers ?? []),
    ...this.#rows.transactions.map((row) => row.external_ref).filter(Boolean),
  ]);

  weekExpenses = $derived(expensesInWeek(this.expenses, clock.today));
  /** This week's allowance. `dayNumber` is 1 on Monday and 7 on Sunday. */
  week = $derived.by(() => {
    const bounds = getManilaWeekBounds(clock.today);
    const dayNumber = diffCalendarDays(bounds.weekStart, clock.today) + 1;
    const spent = sumCentavos(this.weekExpenses.map((e) => e.amountCentavos));
    return {
      ...bounds,
      ...computeWeeklyBudgetSummary(this.weeklyBudgetCentavos, spent),
      dayNumber,
      daysLeft: 8 - dayNumber,
      pace: budgetPace(this.weeklyBudgetCentavos, spent, dayNumber),
    };
  });

  totalBalanceCentavos = $derived(sumCentavos(this.activeAccounts.map((a) => a.balanceCentavos)));
  totalSavedCentavos = $derived(sumCentavos(this.goals.map((g) => g.savedCentavos)));

  async open(userId, profile) {
    this.#userId = userId;
    this.#hidden = readHidden(userId);
    this.#rows = { ...NO_ROWS, profile };
    this.status = 'loading';
    await this.reload(...Object.keys(NO_ROWS).filter((table) => table !== 'profile'));
  }

  close() {
    this.#userId = null;
    this.#rows = NO_ROWS;
    this.#hidden = [];
    this.status = 'idle';
    this.error = null;
    forgetSuggestions();
  }

  retry = () => {
    this.status = 'loading';
    return this.reload(...Object.keys(NO_ROWS));
  };

  /** Reads the named tables again. What is on screen stays until they arrive. */
  async reload(...tables) {
    const userId = this.#userId;
    try {
      const rows = await Promise.all(tables.map((table) => READ[table](userId)));
      if (userId !== this.#userId) return;
      this.#rows = { ...this.#rows, ...Object.fromEntries(tables.map((t, i) => [t, rows[i]])) };
      this.status = 'ready';
      this.error = null;
    } catch (error) {
      if (userId !== this.#userId) return;
      console.error('[Chestlist][money]', error?.code ?? error?.name);
      this.error = errorMessage(error);
      if (this.status === 'loading') this.status = 'failed';
    }
  }

  // ---- Expenses ----

  async addExpense(expense) {
    const row = await expensesApi.insertExpense(this.#userId, expense);
    this.#rows = { ...this.#rows, transactions: [row, ...this.#rows.transactions] };
    if (expense.accountId) saveLastAccountId(expense.accountId);
    return this.expenses.find((e) => e.id === row.id);
  }

  async editExpense(before, next) {
    const isCategoryChanged =
      before.categoryId !== next.category.id ||
      before.subcategoryId !== (next.subcategoryId ?? null);
    await expensesApi.updateExpense(this.#userId, before.id, {
      ...next,
      isCategoryChosen: before.categoryUserConfirmed || isCategoryChanged,
    });
    if (isCategoryChanged) await this.learn(next.title, next.category.id, next.subcategoryId);
    await this.reload('transactions');
  }

  async removeExpense(id) {
    await expensesApi.deleteExpense(id);
    this.#rows = {
      ...this.#rows,
      transactions: this.#rows.transactions.filter((row) => row.id !== id),
    };
  }

  /** Remembering a choice is a help, not a promise: the expense is saved either way. */
  async learn(title, categoryId, subcategoryId) {
    const keyword = normalizeText(title);
    if (!keyword) return;
    try {
      await categoriesApi.saveRule(this.#userId, keyword, categoryId, subcategoryId);
      await this.reload('rules');
    } catch {
      console.error('[Chestlist][learn] not saved');
    }
  }

  async forgetRule(id) {
    await categoriesApi.deleteRule(this.#userId, id);
    await this.reload('rules');
  }

  // ---- Allowance and limits ----

  async setWeeklyBudget(weeklyBudgetCentavos) {
    await saveMoney('/budget', { method: 'PUT', body: { weeklyBudgetCentavos } });
    this.#patchProfile({ weekly_budget_centavos: weeklyBudgetCentavos });
  }

  /** A limit of 0 removes it. */
  async setLimit(categoryKey, centavos) {
    const limits = { ...this.limits, [categoryKey]: centavos };
    if (centavos === 0) delete limits[categoryKey];
    await this.#saveProfile({ category_limits: limits });
  }

  setUseSubcategories = (isOn) => this.#saveProfile({ use_subcategories: isOn });

  async #saveProfile(fields) {
    await updateProfile(this.#userId, fields);
    this.#patchProfile(fields);
  }

  #patchProfile(fields) {
    this.#rows = { ...this.#rows, profile: { ...this.#rows.profile, ...fields } };
  }

  // ---- Categories ----

  async saveCategory(category, fields) {
    if (category) await categoriesApi.updateCategory(this.#userId, category.id, fields);
    else await categoriesApi.createCategory(this.#userId, this.categories, fields);
    await this.reload('categories');
  }

  async removeCategory(category, moveTo) {
    const ids = this.expenses.filter((e) => e.categoryId === category.id).map((e) => e.id);
    await categoriesApi.deleteCategory(this.#userId, category, ids, moveTo);
    if (this.limits[category.key]) await this.setLimit(category.key, 0);
    await this.reload('categories', 'subcategories', 'transactions', 'rules');
  }

  /** Puts a built-in category or subcategory away on this device, or brings it back. */
  setHidden(id, isHidden) {
    const rest = this.#hidden.filter((hidden) => hidden !== id);
    this.#hidden = isHidden ? [...rest, id] : rest;
    try {
      window.localStorage.setItem(hiddenKey(this.#userId), JSON.stringify(this.#hidden));
    } catch {
      // Storage is blocked: the choice lasts until the page closes.
    }
  }

  async addSubcategory(category, label) {
    const row = await categoriesApi.createSubcategory(this.#userId, category, label);
    await this.reload('subcategories');
    return row.id;
  }

  async removeSubcategory(sub) {
    const ids = this.expenses.filter((e) => e.subcategoryId === sub.id).map((e) => e.id);
    await categoriesApi.deleteSubcategory(this.#userId, sub, ids);
    await this.reload('subcategories', 'transactions');
  }

  categoryOf = (expense) => resolveCategory(this.categories, expense.category, expense.categoryId);

  // ---- Accounts ----

  async addAccount(account) {
    await accountsApi.createAccount(account);
    await this.reload('accounts');
  }

  async updateBalance(account, centavos) {
    await accountsApi.setAccountBalance(account.id, centavos, clock.today);
    await accountsApi.markAccountChecked(this.#userId, account.id);
    await this.reload('accounts', 'transactions');
  }

  /** Money that came in, from a pasted bank message. */
  async addDeposit(deposit) {
    await expensesApi.insertDeposit(this.#userId, deposit);
    await this.reload('transactions');
  }

  // ---- Savings ----

  async addGoal(goal) {
    await savingsApi.createGoal(goal);
    await this.reload('goals');
  }

  async editGoal(id, fields) {
    await savingsApi.updateGoal(this.#userId, id, fields);
    await this.reload('goals');
  }

  async removeGoal(id) {
    await savingsApi.deleteGoal(this.#userId, id);
    await this.reload('goals', 'deposits');
  }

  /** `from` is the account the money leaves. Without one only the goal goes up. */
  async deposit(goal, amountCentavos, from) {
    const kept = this.accounts.find((a) => a.name === goal.backingAccount);
    const isMoving = from && from.id !== kept?.id;
    const result = await savingsApi.depositToGoal(goal.id, {
      amountCentavos,
      date: clock.today,
      fromAccountName: from?.name ?? goal.backingAccount,
      ...(isMoving && { fromAccountId: from.id }),
      ...(isMoving && kept && { backingAccountId: kept.id }),
    });
    await this.reload('goals', 'deposits', 'transactions');
    return { ...result, stars: await awardStars('savings_deposit', clock.today) };
  }

  async withdraw(goal, amountCentavos, to) {
    const kept = this.accounts.find((a) => a.name === goal.backingAccount);
    const isMoving = to.id !== kept?.id;
    await savingsApi.withdrawFromGoal(goal.id, {
      amountCentavos,
      date: clock.today,
      toAccountName: to.name,
      ...(isMoving && { toAccountId: to.id }),
      ...(isMoving && kept && { backingAccountId: kept.id }),
    });
    await this.reload('goals', 'deposits', 'transactions');
  }

  // ---- Debts ----

  async saveDebt(debt, fields) {
    if (debt) await debtsApi.updateDebt(this.#userId, debt, fields);
    else await debtsApi.createDebt(fields);
    await this.reload('debts');
  }

  async payDebt(debt, payment) {
    const result = await debtsApi.payDebt(debt.id, payment);
    await this.reload('debts', 'payments', 'transactions');
    return result;
  }

  async removePayment(payment) {
    try {
      await debtsApi.deletePayment(this.#userId, payment);
    } finally {
      await this.reload('debts', 'payments', 'transactions');
    }
  }

  async archiveDebt(debt) {
    await debtsApi.archiveDebt(this.#userId, debt.id);
    await this.reload('debts');
  }

  async restoreDebt(debt) {
    await debtsApi.restoreDebt(this.#userId, debt);
    await this.reload('debts');
  }

  async removeDebt(debt) {
    await debtsApi.deleteDebt(this.#userId, debt.id);
    await this.reload('debts', 'payments');
  }
}

export const money = new Money();
