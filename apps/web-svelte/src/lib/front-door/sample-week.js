/** The sample week on the landing page. Every figure shown there is worked out from this list. */

export const ALLOWANCE = 500_000;
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** The sample stands on Wednesday; 0 is Monday. */
export const TODAY = 2;

const expense = (id, name, category, centavos, day) => ({ id, name, category, centavos, day });

/** Category name, clay icon and color token. */
export const CATEGORIES = {
  food: { label: 'Food', icon: 'bowl' },
  groceries: { label: 'Groceries', icon: 'cart' },
  transport: { label: 'Transport', icon: 'bus' },
  school: { label: 'School', icon: 'pencil' },
  bills: { label: 'Load and bills', icon: 'bulb' },
  care: { label: 'Personal care', icon: 'lipstick' },
};

export const WEEK = [
  expense('rice', 'Rice and eggs', 'groceries', 62_000, 0),
  expense('jeep', 'Jeepney', 'transport', 5_200, 1),
  expense('copy', 'Photocopies', 'school', 18_000, 1),
  expense('load', 'Mobile load', 'bills', 15_000, TODAY),
];

export const TO_ADD = [
  expense('tea', 'Milk tea', 'food', 12_000, TODAY),
  expense('grab', 'Grab ride', 'transport', 24_000, TODAY),
  expense('tint', 'Lip tint', 'care', 45_000, TODAY),
];

const total = (list) => list.reduce((sum, item) => sum + item.centavos, 0);

export function summarize(expenses) {
  const spent = total(expenses);
  const left = ALLOWANCE - spent;
  const evenByTonight = Math.round((ALLOWANCE * (TODAY + 1)) / DAYS.length / 100) * 100;
  const byDay = DAYS.map((_, day) => expenses.filter((item) => item.day === day));
  return {
    spent,
    left,
    /** Whole pesos a day, rounded down so the days never add up to more than what is left. */
    perDay: Math.max(0, Math.floor(left / (DAYS.length - TODAY) / 100) * 100),
    evenByTonight,
    isFast: spent > evenByTonight,
    share: Math.min(1, spent / ALLOWANCE),
    byDay,
    /** A full bar: an even day's share, or the biggest day when that is more. */
    tallest: Math.max(ALLOWANCE / DAYS.length, ...byDay.map(total)),
  };
}
