import { api, rawApi } from './client.js';

/** The diary stays behind its PIN: the server keeps an HttpOnly cookie while it is unlocked. */
const NOTES = '/notes';
const post = (path, body) => api(`${NOTES}${path}`, { method: 'POST', body });

export const diaryApi = {
  pinStatus: () => api(`${NOTES}/pin-status`),
  setPin: (pin) => post('/pin/set', { pin }),
  unlock: (pin) => post('/unlock', { pin }),
  lock: () => post('/lock', {}),
  resetPin: (password, newPin) => post('/pin/reset', { password, newPin }),
  entries: () => api(`${NOTES}/entries`),
  save: (entry) => post('/entries', entry),
  remove: (id) => api(`${NOTES}/entries/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  readMood: (content, personalContext) =>
    rawApi('/analyze-note', {
      method: 'POST',
      body: { content, personalContext },
      signal: AbortSignal.timeout(8000),
    }),
};
