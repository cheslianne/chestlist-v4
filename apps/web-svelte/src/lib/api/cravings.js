import { api } from './client.js';

const q = encodeURIComponent;

/** The server keeps a craving's price in pesos. Everything here uses whole centavos. */
const toCentavos = (pesos) => Math.round(Number(pesos) * 100);

export const cravings = {
  async year(year) {
    const data = await api(`/cravings?year=${year}`);
    return data.cravings.map(({ price, ...craving }) => ({
      ...craving,
      priceCentavos: toCentavos(price),
    }));
  },
  create: (item, priceCentavos) =>
    api('/cravings', { method: 'POST', body: { item, price: priceCentavos / 100 } }),
  decide: (id, status) => api(`/cravings/${q(id)}/decision`, { method: 'PUT', body: { status } }),
  remove: (id) => api(`/cravings/${q(id)}`, { method: 'DELETE' }),
};
