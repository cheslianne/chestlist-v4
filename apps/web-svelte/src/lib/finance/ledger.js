import { addCalendarDays, diffCalendarDays, getManilaDateString } from '@chestlist/domain/dates';
import { computeDebtStatus } from '@chestlist/domain/debt';
import { normalizeDebtType, pickLatestConfirmationDate } from '@chestlist/domain/financeMappers';
import { computeBalanceFromLedger } from '@chestlist/domain/money';
import { computeSavingsProgress, signedGoalMovementCentavos } from '@chestlist/domain/savings';
import { resolveCategory } from './categories.js';

/**
 * Database rows in, what the pages show out. Nothing here reads or saves. Every amount is a whole
 * number of centavos (R-1).
 */

export const ACCOUNT_TYPES = [
  { value: 'bank', label: 'Bank' },
  { value: 'ewallet', label: 'E-wallet' },
  { value: 'digital_bank', label: 'Digital bank' },
  { value: 'cash_stash', label: 'Cash stash' },
];
export const accountTypeLabel = (type) =>
  ACCOUNT_TYPES.find((t) => t.value === type)?.label ?? 'Bank';

const TRANSACTION_LABEL = {
  expense: 'expense',
  income: 'deposit',
  transfer_in: 'transfer in',
  transfer_out: 'transfer out',
  savings_deposit: 'savings deposit',
  debt_payment: 'debt payment',
  adjustment: 'balance adjustment',
};
export const transactionLabel = (type) => TRANSACTION_LABEL[type] ?? 'transaction';

/** A balance older than a week is worth checking again. */
const STALE_DAYS = 7;

const centavos = (value) => Math.trunc(Number(value) || 0);
const timeOf = (value) => new Date(value ?? 0).getTime() || 0;
const dayOf = (value) => getManilaDateString(value ? new Date(value) : new Date());

/** Noon in Manila, so a day never slips into the one beside it. */
export const noonOn = (date) => `${date}T12:00:00+08:00`;

function directionOf(row) {
  if (row.direction) return row.direction === 'in' ? 'inflow' : 'outflow';
  if (row.type === 'income') return 'inflow';
  if (row.type === 'transfer') {
    return /^transfer to\b/i.test(row.description ?? '') ? 'outflow' : 'inflow';
  }
  return 'outflow';
}

/** One saved row, as it shows in the account it belongs to. A transfer shows in both accounts. */
export function entriesOf(row, accountNames) {
  const entry = {
    id: row.id,
    accountId: row.account_id,
    type: row.type,
    amountCentavos: Math.abs(centavos(row.amount_centavos)),
    description: row.description ?? '',
    date: dayOf(row.occurred_at ?? row.created_at),
    createdAt: timeOf(row.created_at),
  };
  if (row.type !== 'transfer' || !row.to_account_id) {
    const direction = directionOf(row);
    const type =
      row.type === 'transfer'
        ? direction === 'inflow'
          ? 'transfer_in'
          : 'transfer_out'
        : row.type;
    return [{ ...entry, type, direction }];
  }
  const from = accountNames.get(row.account_id) ?? 'account';
  const to = accountNames.get(row.to_account_id) ?? 'account';
  const goal = /^Transfer to .+? for (.+)$/i.exec(entry.description)?.[1];
  const out = {
    ...entry,
    type: 'transfer_out',
    direction: 'outflow',
    description: entry.description || `Transfer to ${to}`,
  };
  if (row.to_account_id === row.account_id) return [out];
  return [
    out,
    {
      ...entry,
      id: `${row.id}-in`,
      accountId: row.to_account_id,
      type: 'transfer_in',
      direction: 'inflow',
      description: `Transfer from ${from}${goal ? ` for ${goal}` : ''}`,
    },
  ];
}

export function buildAccounts(rows, transactionRows, today) {
  const names = new Map(rows.map((row) => [row.id, row.name]));
  const byAccount = new Map(rows.map((row) => [row.id, []]));
  for (const row of transactionRows) {
    for (const entry of entriesOf(row, names)) byAccount.get(entry.accountId)?.push(entry);
  }
  return rows.map((row) => {
    // Newest day first; a back-dated entry sits with its own day.
    const entries = byAccount
      .get(row.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const checkedOn = pickLatestConfirmationDate({
      balanceConfirmedAt: row.balance_confirmed_at,
      lastConfirmedDate: row.last_confirmed_date,
      latestAdjustmentDate: entries.find((e) => e.type === 'adjustment')?.date,
      createdDate: dayOf(row.created_at),
    });
    return {
      id: row.id,
      name: row.name,
      nickname: row.nickname || '',
      type: row.type,
      last4: row.last4 || '',
      color: row.card_color || '#EFECE6',
      textColor: row.text_color || '#3A2E33',
      isArchived: Boolean(row.is_archived),
      balanceCentavos: Math.max(
        0,
        computeBalanceFromLedger(centavos(row.opening_balance_centavos), entries)
      ),
      checkedOn,
      isStale: diffCalendarDays(checkedOn, today) > STALE_DAYS,
      entries,
    };
  });
}

export function buildExpenses(transactionRows, categories, accountRows) {
  const names = new Map(accountRows.map((row) => [row.id, row.name]));
  return transactionRows
    .filter((row) => row.type === 'expense')
    .map((row) => {
      const category = resolveCategory(categories, row.category, row.category_id);
      const sub = category.subcategories.find((s) => s.id === row.subcategory_id);
      return {
        id: row.id,
        title: row.description || 'Expense',
        amountCentavos: Math.abs(centavos(row.amount_centavos)),
        category: category.label,
        categoryId: category.id,
        subcategoryId: sub?.id ?? null,
        subcategoryLabel: sub?.label ?? null,
        categoryUserConfirmed: Boolean(row.category_user_confirmed),
        merchant: row.merchant ?? null,
        accountId: row.account_id,
        account: names.get(row.account_id),
        note: row.notes || (row.external_ref ? `Ref: ${row.external_ref}` : ''),
        date: dayOf(row.occurred_at ?? row.created_at),
        createdAt: timeOf(row.created_at),
      };
    });
}

export function buildGoals(rows, movementRows, today) {
  return rows.map((row) => {
    const movements = movementRows
      .filter((m) => m.goal_id === row.id)
      .map((m) => ({
        id: m.id,
        amountCentavos: signedGoalMovementCentavos(centavos(m.amount_centavos), m.kind),
        date: m.date,
        account: m.from_account || row.backing_account,
        createdAt: timeOf(m.created_at),
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const goal = {
      id: row.id,
      title: row.title,
      targetCentavos: centavos(row.target_centavos),
      startDate: row.start_date,
      deadline: row.deadline,
      backingAccount: row.backing_account,
      skin: row.container_skin,
      note: row.note || '',
      movements,
    };
    return {
      ...goal,
      ...computeSavingsProgress({
        targetCentavos: goal.targetCentavos,
        savedCentavos: movements.reduce((sum, m) => sum + m.amountCentavos, 0),
        startDate: goal.startDate,
        deadline: goal.deadline,
        todayDate: today,
      }),
    };
  });
}

/** What is still to save each day, in words that match the goal's state. */
export function goalStatus(goal, money) {
  if (goal.isReached) return { text: 'Goal reached', tone: 'good' };
  if (goal.isDeadlinePassed) {
    return { text: `Deadline passed, ${money(goal.remainingCentavos)} to go`, tone: 'alert' };
  }
  return { text: `${money(goal.requiredPerDayCentavos)} a day gets you there`, tone: undefined };
}

/** Money put in minus money taken out over the last 7 days, today included. */
export function savedInLastWeek(goals, today) {
  const since = addCalendarDays(today, -6);
  return goals
    .flatMap((goal) => goal.movements)
    .filter((m) => m.date >= since && m.date <= today)
    .reduce((sum, m) => sum + m.amountCentavos, 0);
}

export function buildDebts(rows, paymentRows, today) {
  return rows.map((row) => {
    const payments = paymentRows
      .filter((p) => p.debt_id === row.id)
      .map((p) => ({
        id: p.id,
        debtId: row.id,
        debtTitle: row.title,
        amountCentavos: centavos(p.amount_centavos),
        date: p.date,
        channel: p.channel || 'GCash',
        account: p.paid_from_account || '',
        transactionId: p.transaction_id,
        createdAt: timeOf(p.created_at),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
    const totalCentavos = centavos(row.total_centavos);
    return {
      id: row.id,
      title: row.title,
      creditor: row.creditor || row.title,
      type: normalizeDebtType(row.type),
      totalCentavos,
      dueDate: row.due_date,
      dueTime: row.due_time?.slice(0, 5) || '09:00',
      remindersEnabled: row.reminders_enabled !== false,
      notes: row.notes || '',
      installmentCount: row.installment_count ?? null,
      isArchived: Boolean(row.is_archived),
      payments,
      ...computeDebtStatus({
        totalCentavos,
        paidCentavos: payments.reduce((sum, p) => sum + p.amountCentavos, 0),
        dueDate: row.due_date,
        todayDate: today,
      }),
    };
  });
}

/** "Due today", "Due in 3 days" or "4 days late". */
export function dueLabel(debt) {
  if (debt.status === 'paid') return 'Paid';
  const days = Math.abs(debt.daysLeft);
  if (debt.daysLeft === 0) return 'Due today';
  const count = `${days} ${days === 1 ? 'day' : 'days'}`;
  return debt.daysLeft < 0 ? `${count} late` : `Due in ${count}`;
}

const MAX_CUPS = 12;

/**
 * Installments as cups. They are exact when the number of installments is known; otherwise the cups
 * left are an estimate from the average payment.
 */
export function installmentCups(debt) {
  const made = debt.payments.length;
  const count = debt.installmentCount;
  if (count) {
    const each = Math.max(1, Math.round(debt.totalCentavos / count));
    const filled =
      debt.remainingCentavos <= 0
        ? count
        : Math.min(count - 1, Math.floor(debt.paidCentavos / each));
    return { filled, total: count, shown: Math.min(count, MAX_CUPS), each, isExact: true };
  }
  const average = made ? Math.round(debt.paidCentavos / made) : 0;
  const left =
    debt.remainingCentavos <= 0 ? 0 : average ? Math.ceil(debt.remainingCentavos / average) : 1;
  return {
    filled: made,
    total: made + left,
    shown: Math.min(made + left, MAX_CUPS),
    each: average,
    isExact: false,
  };
}
