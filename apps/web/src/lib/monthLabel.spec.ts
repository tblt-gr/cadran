import { describe, expect, it } from 'vitest';
import {
  axisTickLabel,
  capitalize,
  formatMonthLabel,
  monthName,
  monthNumberName,
  monthYearLabel,
  shortMonthName,
  shortMonthYearLabel,
} from './monthLabel';

describe('month labels', () => {
  it('capitalises the long month and year from the text key, in the UTC calendar', () => {
    expect(formatMonthLabel('2026-09', 'fr')).toBe('Septembre 2026');
    expect(formatMonthLabel('2026-01', 'en')).toBe('January 2026');
    expect(formatMonthLabel('2024-12', 'fr')).toBe('Décembre 2024');
  });

  it.each([
    ['fr', 'septembre', 'septembre 2026', 'sept.', 'sept. 2026'],
    ['en', 'September', 'September 2026', 'Sep', 'Sep 2026'],
  ])('writes every form in %s', (locale, name, withYear, short, shortWithYear) => {
    expect(monthName('2026-09', locale)).toBe(name);
    expect(monthNumberName(9, locale)).toBe(name);
    expect(monthYearLabel('2026-09', locale)).toBe(withYear);
    expect(shortMonthName('2026-09', locale)).toBe(short);
    expect(shortMonthYearLabel('2026-09', locale)).toBe(shortWithYear);
  });

  it('names the first and last month of a year', () => {
    expect(monthNumberName(1, 'fr')).toBe('janvier');
    expect(monthNumberName(12, 'fr')).toBe('décembre');
  });

  it('capitalises the first letter only', () => {
    expect(capitalize('août 2026', 'fr')).toBe('Août 2026');
  });

  it('tells a January by its year on an axis', () => {
    expect(axisTickLabel('2026-01', 'fr')).toBe('2026');
    expect(axisTickLabel('2026-09', 'fr')).toBe('Septembre 2026');
  });
});
