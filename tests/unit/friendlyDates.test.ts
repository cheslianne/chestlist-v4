import { describe, expect, it } from 'vitest';
import { friendlyDate, friendlyTime } from '@chestlist/domain/dates';

describe('friendlyDate (ADR-078)', () => {
  it('reads like a spoken date', () => {
    expect(friendlyDate('2026-12-16', 'long', '2026-12-29')).toBe('Wednesday, December 16');
    expect(friendlyDate('2026-12-16', 'short', '2026-12-29')).toBe('Wed, Dec 16');
  });

  it('adds the year only when it is not this year', () => {
    expect(friendlyDate('2027-01-01', 'short', '2026-12-29')).toBe('Fri, Jan 1, 2027');
  });

  it('leaves text that is not a stored date alone', () => {
    expect(friendlyDate('Today')).toBe('Today');
    expect(friendlyDate('')).toBe('');
  });
});

describe('friendlyTime (ADR-078)', () => {
  it('uses a 12-hour clock', () => {
    expect(friendlyTime('00:05')).toBe('12:05 AM');
    expect(friendlyTime('09:00')).toBe('9:00 AM');
    expect(friendlyTime('12:30')).toBe('12:30 PM');
    expect(friendlyTime('17:00')).toBe('5:00 PM');
    expect(friendlyTime('noon')).toBe('noon');
  });
});
