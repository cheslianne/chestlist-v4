import { noonOn } from '../finance/ledger.js';
import { UserSafeError } from '../errors.js';
import { ApiError, saveMoney } from './client.js';
import { insertRow, updateRow } from './tables.js';

const wholeCentavos = (amount) => {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new UserSafeError('Enter an amount greater than ₱0.');
  }
  return amount;
};

/** A subcategory that is not in the database must not cost the person their expense. */
const isSubcategoryError = (error) => error.code === '23503';

/** Saves a new expense and returns its row. The id is made here, so a repeat cannot be saved twice. */
export async function insertExpense(userId, expense) {
  const row = {
    id: crypto.randomUUID(),
    user_id: userId,
    account_id: expense.accountId || null,
    type: 'expense',
    amount_centavos: wholeCentavos(expense.amountCentavos),
    description: expense.title,
    notes: expense.note || null,
    category: expense.category.key,
    category_id: expense.category.id,
    subcategory_id: expense.subcategoryId ?? null,
    category_confidence: expense.categoryConfidence ?? null,
    category_user_confirmed: Boolean(expense.isCategoryChosen),
    external_ref: expense.reference || null,
    source: expense.source ?? 'manual',
    occurred_at: noonOn(expense.date),
  };
  try {
    return await insertRow('transactions', row);
  } catch (error) {
    if (!row.subcategory_id || !isSubcategoryError(error)) throw error;
    return insertRow('transactions', { ...row, subcategory_id: null });
  }
}

/** Money that came in, read from a pasted bank message. */
export const insertDeposit = (userId, { accountId, amountCentavos, from, reference, date }) =>
  insertRow('transactions', {
    id: crypto.randomUUID(),
    user_id: userId,
    account_id: accountId,
    type: 'income',
    amount_centavos: wholeCentavos(amountCentavos),
    description: `Deposit: ${from}`,
    external_ref: reference || null,
    source: 'sms_paste',
    occurred_at: noonOn(date),
  });

export const updateExpense = (userId, id, expense) =>
  updateRow('transactions', userId, id, {
    account_id: expense.accountId || null,
    amount_centavos: wholeCentavos(expense.amountCentavos),
    description: expense.title,
    notes: expense.note || null,
    category: expense.category.key,
    category_id: expense.category.id,
    subcategory_id: expense.subcategoryId ?? null,
    category_user_confirmed: expense.isCategoryChosen,
    occurred_at: noonOn(expense.date),
  });

/** Removing twice is fine: an expense that is already gone counts as removed. */
export async function deleteExpense(id) {
  try {
    await saveMoney(`/transactions/${id}`, { method: 'DELETE', key: crypto.randomUUID() });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}
