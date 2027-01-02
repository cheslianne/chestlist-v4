import { api } from './client.js';

const q = encodeURIComponent;

export const habits = {
  month: (year, month) => api(`/habits/monthly?year=${year}&month=${month}`),
  create: (habit) => api('/habits', { method: 'POST', body: habit }),
  update: (id, fields) => api(`/habits/${q(id)}`, { method: 'PATCH', body: fields }),
  remove: (id) => api(`/habits/${q(id)}`, { method: 'DELETE' }),
  tick: (id, logDate, completed) =>
    api(`/habits/${q(id)}/tick`, { method: 'PUT', body: { logDate, completed } }),
};
