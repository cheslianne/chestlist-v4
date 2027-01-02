const two = (number) => String(number).padStart(2, '0');

/** Every date of a month given as 'YYYY-MM'. */
export function datesOfMonth(month) {
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length: last }, (_, i) => `${month}-${two(i + 1)}`);
}

/** Where habits with a longer rhythm are stamped: weeks of the month, the month, or quarters. */
export function longerStamps(cadence, month) {
  if (cadence === 'weekly') {
    return datesOfMonth(month)
      .filter((date) => (Number(date.slice(8)) - 1) % 7 === 0)
      .map((date, i) => ({ date, label: `Week ${i + 1}` }));
  }
  if (cadence === 'monthly') return [{ date: `${month}-01`, label: 'This month' }];
  return ['01', '04', '07', '10'].map((number, i) => ({
    date: `${month.slice(0, 4)}-${number}-01`,
    label: `Quarter ${i + 1}`,
  }));
}
