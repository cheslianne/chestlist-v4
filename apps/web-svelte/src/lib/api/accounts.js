import { saveMoney } from './client.js';
import { updateRow } from './tables.js';

export const createAccount = (account) => saveMoney('/accounts', { body: account });

/** Records the difference as an adjustment, so older entries never change. */
export const setAccountBalance = (id, targetBalanceCentavos, confirmedDate) =>
  saveMoney(`/accounts/${id}/balance`, { body: { targetBalanceCentavos, confirmedDate } });

/** The adjustment saves the day only; this also saves the time, which the older app reads. */
export const markAccountChecked = (userId, id) =>
  updateRow('accounts', userId, id, { balance_confirmed_at: new Date().toISOString() });
