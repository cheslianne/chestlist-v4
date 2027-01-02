import { saveMoney } from './client.js';
import { deleteRow, updateRow } from './tables.js';

/** The value the server takes for each kind of debt. */
export const DEBT_TYPES = [
  { value: 'paylater', label: 'Pay later' },
  { value: 'personal', label: 'Personal' },
  { value: 'loan', label: 'Loan' },
  { value: 'other', label: 'Other' },
];

const typeLabel = (value) => DEBT_TYPES.find((t) => t.value === value).label;

export const createDebt = (debt) => saveMoney('/debts', { body: debt });

export function payDebt(debtId, payment) {
  const externalRef = crypto.randomUUID();
  return saveMoney(`/debts/${debtId}/payments`, {
    key: externalRef,
    body: { ...payment, externalRef },
  });
}

/** The creditor follows the name unless it was set apart. */
export const updateDebt = (userId, debt, next) =>
  updateRow('debts', userId, debt.id, {
    title: next.title,
    creditor: debt.creditor === debt.title ? next.title : debt.creditor,
    type: typeLabel(next.type),
    total_centavos: next.totalCentavos,
    due_date: next.dueDate,
    due_time: next.dueTime,
    reminders_enabled: next.remindersEnabled,
    notes: next.notes || null,
    installment_count: next.installmentCount ?? null,
    was_completed: debt.paidCentavos >= next.totalCentavos,
  });

export const archiveDebt = (userId, id) => updateRow('debts', userId, id, { is_archived: true });

export const restoreDebt = (userId, debt) =>
  updateRow('debts', userId, debt.id, {
    is_archived: false,
    ...(debt.remainingCentavos > 0 && { was_completed: false }),
  });

export const deleteDebt = (userId, id) => deleteRow('debts', userId, id);

/** Takes a payment back, returns the money to the account, and opens the debt again. */
export async function deletePayment(userId, payment) {
  await deleteRow('debt_payments', userId, payment.id);
  if (payment.transactionId) {
    await updateRow('transactions', userId, payment.transactionId, {
      deleted_at: new Date().toISOString(),
    });
  }
  await updateRow('debts', userId, payment.debtId, { was_completed: false, is_archived: false });
}
