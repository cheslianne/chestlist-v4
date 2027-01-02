/** Monday-first grid of one month: empty cells before the 1st, then each date. */
export function monthCells(date) {
  const [year, month] = date.split('-').map(Number);
  const before = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dates = Array.from(
    { length: count },
    (_, at) => `${date.slice(0, 7)}-${String(at + 1).padStart(2, '0')}`
  );
  return { before, dates };
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
