import { api } from './client.js';

const ROOT = '/reminders';

export const reminders = {
  read: () => api(ROOT),
  save: async (settings) =>
    (await api(`${ROOT}/settings`, { method: 'PUT', body: settings })).settings,
  subscribe: (device) => api(`${ROOT}/subscribe`, { method: 'POST', body: device }),
  unsubscribe: (endpoint) => api(`${ROOT}/unsubscribe`, { method: 'POST', body: { endpoint } }),
  test: () => api(`${ROOT}/test`, { method: 'POST' }),
};
