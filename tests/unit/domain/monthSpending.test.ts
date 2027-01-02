import { describe, expect, it } from 'vitest';
import { compareMonthSpending, shiftMonthKey } from '@chestlist/domain/budget';

const e = (date: string, amountCentavos: number) => ({ date, amountCentavos });

describe('monthly spending (ADR-088)', () => {
  it('moves across years', () => {
    expect(shiftMonthKey('2027-01', -1)).toBe('2026-12');
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2027-03', -15)).toBe('2025-12');
  });

  const all = [
    e('2026-11-30', 5000),
    e('2026-12-02', 10000),
    e('2026-12-03', 700),
    e('2026-12-31', 20000),
    e('2027-01-01', 3000),
    e('2027-01-02', 1000),
  ];

  it('compares a running month with the same days of the month before', () => {
    const m = compareMonthSpending(all, '2027-01', '2027-01-02');
    expect(m).toMatchObject({
      spentCentavos: 4000,
      previousMonth: '2026-12',
      previousSpentCentavos: 10000,
      previousTotalCentavos: 30700,
      throughDay: 2,
    });
  });

  it('compares a finished month with the whole month before', () => {
    const m = compareMonthSpending(all, '2026-12', '2027-01-02');
    expect(m).toMatchObject({
      spentCentavos: 30700,
      previousSpentCentavos: 5000,
      throughDay: null,
    });
  });

  it('uses all of a shorter month before the 31st', () => {
    const list = [e('2027-02-28', 900), e('2027-03-31', 100)];
    expect(compareMonthSpending(list, '2027-03', '2027-03-31').previousSpentCentavos).toBe(900);
  });
});
