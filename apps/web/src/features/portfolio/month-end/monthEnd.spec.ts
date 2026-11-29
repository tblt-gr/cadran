import { describe, expect, it } from 'vitest';
import { dueMonthLabel, parseMonthEnd } from './monthEnd';

describe('month end helpers', () => {
  it('accepts only a well formed month', () => {
    expect(parseMonthEnd('2026-09')).toBe('2026-09');
    expect(parseMonthEnd('2026-13')).toBeNull();
    expect(parseMonthEnd('2026-9')).toBeNull();
    expect(parseMonthEnd('nope')).toBeNull();
    expect(parseMonthEnd(null)).toBeNull();
  });
});

describe('dueMonthLabel', () => {
  it('adds the year only when due months span several years', () => {
    expect(dueMonthLabel('2026-09', ['2026-08', '2026-09'], 'fr')).toBe('septembre');
    expect(dueMonthLabel('2025-12', ['2025-12', '2026-01'], 'fr')).toBe('décembre 2025');
  });
});
