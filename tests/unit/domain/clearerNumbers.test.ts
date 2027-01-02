// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { batteryCellFill } from '@chestlist/domain/energy';
import { maskPesos } from '@chestlist/domain/money';
import { expenseSavedMessage } from '@/lib/expenseSavedMessage';
import { readLastAccountId, saveLastAccountId } from '@/lib/lastAccount';
import { clearDeviceData } from '@/lib/clearDeviceData';

describe('energy battery', () => {
  const filled = (cells: number[]) => cells.reduce((a, b) => a + b, 0) / cells.length;
  it('fills the same share as the level', () => {
    expect(batteryCellFill('50')).toEqual([1, 1, 0, 0]);
    expect(filled(batteryCellFill('30'))).toBeCloseTo(0.3);
    expect(filled(batteryCellFill('100'))).toBe(1);
  });
  it('keeps a sliver for rest and stays empty when nothing is picked', () => {
    expect(filled(batteryCellFill('rest'))).toBeCloseTo(0.1);
    expect(batteryCellFill(null)).toEqual([0, 0, 0, 0]);
  });
});

describe('Discrete Mode in sentences', () => {
  it('hides every peso amount and nothing else', () => {
    expect(maskPesos('Ate Joy: ₱1,500.00 due in 3 days, paid ₱200')).toBe(
      'Ate Joy: ₱•••• due in 3 days, paid ₱••••'
    );
  });
});

describe('the message after adding an expense', () => {
  const expense = { title: 'Jollibee', amountCentavos: 15000, category: 'Food', account: 'BPI' };
  it('says what, how much, category and account', () => {
    const text = expenseSavedMessage(expense, { discrete: false, isThisWeek: true });
    expect(text).toMatch(/^Added Jollibee, ₱150(\.00)?, Food, BPI$/);
  });
  it('hides the amount in Discrete Mode and says when it is in another week', () => {
    const text = expenseSavedMessage(expense, { discrete: true, isThisWeek: false });
    expect(text).not.toContain('150');
    expect(text).toContain('Past weeks');
  });
});

describe('last account used', () => {
  beforeEach(() => localStorage.clear());
  it('is remembered on the device until logging out', () => {
    expect(readLastAccountId()).toBeNull();
    saveLastAccountId('acc-1');
    expect(readLastAccountId()).toBe('acc-1');
    clearDeviceData();
    expect(readLastAccountId()).toBeNull();
  });
});
