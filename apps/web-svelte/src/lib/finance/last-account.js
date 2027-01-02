const KEY = 'chestlist_last_account_v1';

/** The account the last expense was paid from, on this device. Logging out clears it (ADR-085). */
export function readLastAccountId() {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveLastAccountId(id) {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Storage is blocked: the form starts on the first account.
  }
}

/** The account to pay from: the last one used, else the first that is not the savings jar. */
export const payingAccount = (accounts, id = readLastAccountId()) =>
  accounts.find((a) => a.id === id) ??
  accounts.find((a) => a.nickname !== 'Alkansya') ??
  accounts[0];
