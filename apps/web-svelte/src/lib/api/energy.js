import { api } from './client.js';

const ENERGY = '/energy-cycle';
const HUAWEI = '/integrations/huawei';
const INTERVALS = '/integrations/intervals';

export const energyDay = (date) => api(`${ENERGY}/dashboard?date=${encodeURIComponent(date)}`);
/** Every check-in of a year, for the Trackers grids. */
export const checkinYear = (year) => api(`/checkins/year?year=${year}`);

export const energyLog = {
  saveDay: (date, fields) => api(`${ENERGY}/daily/${date}`, { method: 'PUT', body: fields }),
  saveStepGoal: (dailyStepGoal) =>
    api(`${ENERGY}/fitness/settings`, { method: 'PUT', body: { dailyStepGoal } }),
  planDay: (date, discreteMode) =>
    api(`${ENERGY}/day-plan`, { method: 'POST', body: { date, discreteMode } }),
  findPatterns: (days) => api(`${ENERGY}/patterns`, { method: 'POST', body: { days } }),
};

export const cycle = {
  saveSettings: (settings) => api(`${ENERGY}/cycle/settings`, { method: 'PUT', body: settings }),
  addLog: (log) => api(`${ENERGY}/cycle/logs`, { method: 'POST', body: log }),
  deleteLog: (id) => api(`${ENERGY}/cycle/logs/${id}`, { method: 'DELETE' }),
};

export const huawei = {
  movement: (date) => api(`${HUAWEI}/movement?date=${encodeURIComponent(date)}`),
  status: () => api(`${HUAWEI}/status`),
  authUrl: () => api(`${HUAWEI}/auth-url`),
  sync: (options) => api(`${HUAWEI}/sync`, { method: 'POST', body: options }),
  disconnect: () => api(`${HUAWEI}/disconnect`, { method: 'DELETE' }),
  readScreenshot: (imageBase64) =>
    api(`${ENERGY}/import-huawei-screenshot`, { method: 'POST', body: { imageBase64 } }),
  importExport: (exportData) =>
    api(`${ENERGY}/import-huawei-json`, { method: 'POST', body: { exportData } }),
};

export const intervals = {
  status: () => api(`${INTERVALS}/status`),
  sync: (options) => api(`${INTERVALS}/sync`, { method: 'POST', body: options }),
};
