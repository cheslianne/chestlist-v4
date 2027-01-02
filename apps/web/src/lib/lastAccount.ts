const KEY = 'chestlist_last_account_v1';

/** The account the last expense was paid from, on this device. Logging out clears it. */
export function readLastAccountId(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveLastAccountId(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // storage unavailable: the form starts on the first account again
  }
}
