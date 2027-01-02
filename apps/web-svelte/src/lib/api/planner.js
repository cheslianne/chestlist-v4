import { api } from './client.js';

const q = encodeURIComponent;

export const planner = {
  day: (date) => api(`/planner/dashboard?date=${q(date)}`),
  saveDay: (date, fields) => api(`/planner/daily/${q(date)}`, { method: 'PUT', body: fields }),

  createBlock: (block) =>
    api('/planner/time-blocks', { method: 'POST', body: { source: 'manual', ...block } }),
  updateBlock: (id, fields) =>
    api(`/planner/time-blocks/${q(id)}`, { method: 'PATCH', body: fields }),
  deleteBlock: (id) => api(`/planner/time-blocks/${q(id)}`, { method: 'DELETE' }),
  addBlockToTasks: (id) => api(`/planner/time-blocks/${q(id)}/task`, { method: 'POST' }),

  createTask: (task) => api('/tasks', { method: 'POST', body: task }),
  updateTask: (id, fields) => api(`/tasks/${q(id)}`, { method: 'PATCH', body: fields }),
  deleteTask: (id) => api(`/tasks/${q(id)}`, { method: 'DELETE' }),

  createProject: (project) => api('/projects', { method: 'POST', body: project }),
  updateProject: (id, fields) => api(`/projects/${q(id)}`, { method: 'PATCH', body: fields }),
  deleteProject: (id) => api(`/projects/${q(id)}`, { method: 'DELETE' }),

  logFocus: (session) => api('/planner/focus-sessions', { method: 'POST', body: session }),
  deleteFocus: (id) => api(`/planner/focus-sessions/${q(id)}`, { method: 'DELETE' }),

  categories: () => api('/planner/categories').then((r) => r.categories),
  createCategory: (category) => api('/planner/categories', { method: 'POST', body: category }),
  updateCategory: (id, fields) =>
    api(`/planner/categories/${q(id)}`, { method: 'PATCH', body: fields }),
};

export const routines = {
  list: (date) => api(`/planner/routines?date=${q(date)}`).then((r) => r.routines),
  create: (name, icon) => api('/planner/routines', { method: 'POST', body: { name, icon } }),
  update: (id, fields) => api(`/planner/routines/${q(id)}`, { method: 'PATCH', body: fields }),
  remove: (id) => api(`/planner/routines/${q(id)}`, { method: 'DELETE' }),
  addStep: (id, title) =>
    api(`/planner/routines/${q(id)}/items`, { method: 'POST', body: { title } }),
  removeStep: (id) => api(`/planner/routine-items/${q(id)}`, { method: 'DELETE' }),
  check: (id, date, done) =>
    api(`/planner/routine-items/${q(id)}/check`, { method: 'PUT', body: { date, done } }),
};

export const review = {
  week: (date) => api(`/reviews/sunday-reset?week=${q(date)}`),
  complete: (answers) => api('/reviews/sunday-reset/complete', { method: 'POST', body: answers }),
  past: () => api('/reviews/weekly').then((r) => r.reviews),
};

export const calendar = {
  signInUrl: () => api('/planner/google-calendar/auth-url').then((r) => r.authUrl),
  connectLink: (url) => api('/planner/google-calendar', { method: 'PUT', body: { url } }),
  sync: () => api('/planner/google-calendar/sync', { method: 'POST' }),
  disconnect: () => api('/planner/google-calendar', { method: 'DELETE' }),
};

export const meals = {
  week: (date) => api(`/planner/meals?date=${q(date)}`),
  plan: (date, slot, title) =>
    api('/planner/meals', { method: 'PUT', body: { date, slot, title: title.trim() } }),
  addGrocery: (name, priceCentavos) =>
    api('/planner/groceries', { method: 'POST', body: { name, priceCentavos } }),
  updateGrocery: (id, fields) =>
    api(`/planner/groceries/${q(id)}`, { method: 'PATCH', body: fields }),
  removeGrocery: (id) => api(`/planner/groceries/${q(id)}`, { method: 'DELETE' }),
  clearBought: () => api('/planner/groceries/clear-bought', { method: 'POST' }),
  /** The server reads the photo in memory and never keeps it. */
  scanReceipt: (imageBase64) =>
    api('/planner/groceries/scan-receipt', { method: 'POST', body: { imageBase64 } }).then(
      (r) => r.scan
    ),
};
