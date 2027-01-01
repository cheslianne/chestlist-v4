/** The Diary locks after 10 idle minutes (ADR-006), on the server and on screen. */
export const DIARY_IDLE_MS = 10 * 60 * 1000;
/** While the Diary is in use, tell the server at most this often, so both sides lock together. */
export const DIARY_RENEW_MS = 2 * 60 * 1000;

export function diarySessionStep(times: {
  now: number;
  lastActivity: number;
  lastRenewal: number;
}): 'lock' | 'renew' | 'wait' {
  const { now, lastActivity, lastRenewal } = times;
  if (now - lastActivity > DIARY_IDLE_MS) return 'lock';
  if (lastActivity > lastRenewal && now - lastRenewal >= DIARY_RENEW_MS) return 'renew';
  return 'wait';
}
