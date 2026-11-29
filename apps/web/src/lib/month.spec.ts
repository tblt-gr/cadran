import { describe, expect, it } from 'vitest';
import {
  clampMonth,
  isBeforeFirstDataMonth,
  isMonth,
  lastDayOfMonth,
  monthOf,
  previousMonth,
  shiftMonth,
} from './month';

describe('month', () => {
  it('reads the month of a day', () => {
    expect(monthOf('2026-09-16')).toBe('2026-09');
  });

  it.each([
    ['2026-09', 0, '2026-09'],
    ['2026-09', -9, '2025-12'],
    ['2026-09', -119, '2016-10'],
    ['2026-12', 1, '2027-01'],
    ['2026-03', -14, '2025-01'],
    ['2026-11', 3, '2027-02'],
  ])('shifts %s by %i to %s', (month, offset, expected) => {
    expect(shiftMonth(month, offset)).toBe(expected);
  });

  it('steps back across a year', () => {
    expect(previousMonth('2026-01')).toBe('2025-12');
  });

  it('accepts only a calendar month', () => {
    expect(isMonth('2026-01')).toBe(true);
    expect(isMonth('2026-12')).toBe(true);
    for (const value of ['2026-13', '2026-00', '2026-1', '2026-01-01', '']) {
      expect(isMonth(value)).toBe(false);
    }
  });

  it.each([
    ['2026-02', '2026-02-28'],
    ['2028-02', '2028-02-29'],
    ['2026-04', '2026-04-30'],
    ['2026-12', '2026-12-31'],
  ])('finds the last day of %s', (month, day) => {
    expect(lastDayOfMonth(month)).toBe(day);
  });

  it('brings a month inside its bounds', () => {
    expect(clampMonth('2026-05', '2026-01', '2026-09')).toBe('2026-05');
    expect(clampMonth('2025-12', '2026-01', '2026-09')).toBe('2026-01');
    expect(clampMonth('2026-10', '2026-01', '2026-09')).toBe('2026-09');
  });

  it('rejects a month before the history only when the history is known', () => {
    expect(isBeforeFirstDataMonth('2025-12', '2026-01')).toBe(true);
    expect(isBeforeFirstDataMonth('2026-01', '2026-01')).toBe(false);
    expect(isBeforeFirstDataMonth('2025-12', null)).toBe(false);
  });
});
