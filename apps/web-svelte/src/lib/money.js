/** Integer centavos only (R-1 to R-5). Same results as `@chestlist/domain/money`, checked in tests. */

export function parsePesoToCentavos(input) {
  const cleaned = String(input).replace(/[₱,\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return 0;
  const negative = cleaned.startsWith('-');
  const [whole, fraction = ''] = (negative ? cleaned.slice(1) : cleaned).split('.');
  const centavos = Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));
  if (!Number.isSafeInteger(centavos)) return 0;
  return negative ? -centavos : centavos;
}

/** True for blank or an amount with at most 2 decimals, so a typing slip is never saved as ₱0. */
export const isPesoAmount = (input) => /^\s*(₱?\s*\d[\d,]*(\.\d{1,2})?)?\s*$/.test(input);

/** What was typed, in centavos. 0 when it is blank, zero or not an amount. */
export const typedCentavos = (input) =>
  isPesoAmount(input) ? Math.max(0, parsePesoToCentavos(input)) : 0;

/** Centavos as they are typed into a field: 125050 is "1250.50". */
export const centavosToInput = (centavos) =>
  centavos ? formatPHP(centavos).replace(/[₱,]/g, '') : '';

export function formatPHP(centavos, { discrete = false } = {}) {
  if (discrete) return '₱••••';
  const safe = Number.isFinite(centavos) ? Math.trunc(centavos) : 0;
  const abs = Math.abs(safe);
  const rest = abs % 100;
  const pesos = Math.floor(abs / 100).toLocaleString('en-PH');
  return `${safe < 0 ? '-' : ''}₱${pesos}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}
