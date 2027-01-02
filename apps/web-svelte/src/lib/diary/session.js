/** The server forgets the PIN after a while, so an open diary tells it that someone is writing. */
export const IDLE_MS = 10 * 60 * 1000;
export const RENEW_MS = 2 * 60 * 1000;

/** What an open diary should do now: 'lock', 'renew' or 'wait'. */
export function sessionStep({ now, lastActivity, lastRenewal }) {
  if (now - lastActivity > IDLE_MS) return 'lock';
  return lastActivity > lastRenewal && now - lastRenewal >= RENEW_MS ? 'renew' : 'wait';
}
