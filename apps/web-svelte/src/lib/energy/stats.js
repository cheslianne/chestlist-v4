import { addCalendarDays } from '@chestlist/domain/dates';
import { ENERGY_PRESETS, formatSleepDuration } from '@chestlist/domain/energy';

const SWEET_SPOT = [7 * 60, 9 * 60];


const notch = (level) => {
  const at = ENERGY_PRESETS.findIndex((preset) => preset.level === level);
  return at < 0 ? null : at + 1;
};

export const METRICS = {
  sleep: {
    label: 'Sleep',
    color: 'var(--c-water)',
    read: (log) => log.sleepMinutes ?? null,
    max: () => 10 * 60,
    target: () => SWEET_SPOT,
    isGood: (value) => value >= SWEET_SPOT[0] && value <= SWEET_SPOT[1],
    format: (value) => formatSleepDuration(Math.round(value)),
    goal: () => '7 to 9 hours',
  },
  energy: {
    label: 'Energy',
    color: 'var(--c-positive)',
    read: (log) => notch(log.energyLevel),
    max: () => ENERGY_PRESETS.length,
    target: () => null,
    isGood: (value) => value >= 3,
    format: (value) => ENERGY_PRESETS[Math.round(value) - 1]?.shortLabel ?? '',
    goal: () => '50% or more',
  },
  steps: {
    label: 'Steps',
    color: 'var(--c-primary)',
    read: (log) => log.steps ?? null,
    max: (goal, values) => Math.max(goal * 1.25, ...values),
    target: (goal) => [goal, goal],
    isGood: (value, goal) => value >= goal,
    format: (value) => Math.round(value).toLocaleString('en-US'),
    goal: (goal) => `${goal.toLocaleString('en-US')} steps`,
  },
};

/** The last `length` days up to `endDate`, one bar each, with the three figures under the chart. */
export function readStats({ logs, endDate, length, metric, stepGoal }) {
  const kind = METRICS[metric];
  const byDate = new Map(logs.map((log) => [log.logDate, kind.read(log)]));
  const days = Array.from({ length }, (_, at) => {
    const date = addCalendarDays(endDate, at - length + 1);
    return { date, value: byDate.get(date) ?? null };
  });
  const values = days.map((day) => day.value).filter((value) => value !== null);
  const max = kind.max(stepGoal, values);
  const share = (value) => Math.min(100, (value / max) * 100);
  const target = kind.target(stepGoal);
  return {
    days: days.map((day) => ({
      ...day,
      share: day.value === null ? 0 : share(day.value),
      isGood: day.value !== null && kind.isGood(day.value, stepGoal),
    })),
    target: target && target.map(share),
    logged: values.length,
    average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    best: values.length ? Math.max(...values) : null,
    onTarget: values.filter((value) => kind.isGood(value, stepGoal)).length,
  };
}
