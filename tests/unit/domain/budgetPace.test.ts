import { describe, expect, it } from 'vitest';
import { budgetPace, evenPaceCentavos } from '@chestlist/domain/budget';
import { manilaDayNumber } from '@chestlist/domain/dates';

describe('weekly budget pace (ADR-079)', () => {
  it('numbers Manila days from Monday 1 to Sunday 7', () => {
    expect(manilaDayNumber('2026-12-14')).toBe(1);
    expect(manilaDayNumber('2026-12-16')).toBe(3);
    expect(manilaDayNumber('2026-12-20')).toBe(7);
    expect(manilaDayNumber('2027-01-01')).toBe(5);
  });

  it('spreads the allowance evenly in whole centavos', () => {
    expect(evenPaceCentavos(350000, 3)).toBe(150000);
    expect(evenPaceCentavos(100000, 1)).toBe(14285);
    expect(evenPaceCentavos(100000, 7)).toBe(100000);
    expect(evenPaceCentavos(100000, 0)).toBe(14285);
    expect(evenPaceCentavos(100000, 9)).toBe(100000);
    expect(evenPaceCentavos(-500, 3)).toBe(0);
  });

  it('gives one status, with the most urgent first', () => {
    expect(budgetPace(0, 5000, 3)).toBe('none');
    expect(budgetPace(350000, 150000, 3)).toBe('on-pace');
    expect(budgetPace(350000, 150001, 3)).toBe('fast');
    expect(budgetPace(350000, 280000, 7)).toBe('tight');
    expect(budgetPace(350000, 350001, 7)).toBe('over');
  });
});
