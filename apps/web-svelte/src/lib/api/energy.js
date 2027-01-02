import { api } from './client.js';

export const energyDay = (date) => api(`/energy-cycle/dashboard?date=${encodeURIComponent(date)}`);
