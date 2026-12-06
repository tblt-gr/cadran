import { describe, expect, it } from 'vitest';
import {
  expenseTransactionsHref,
  monthBounds,
  uncategorizedTransactionsHref,
} from './expenseTransactionsHref';

describe('expenseTransactionsHref', () => {
  const period = monthBounds('2026-02');

  it('bounds the month, leap years included', () => {
    expect(monthBounds('2024-02')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(period).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('keeps the sub-categories of a parent only when asked', () => {
    const plain = new URL(expenseTransactionsHref(['c1'], period, null)!, 'https://x.test');
    expect(plain.searchParams.get('includeDescendants')).toBeNull();
    const parent = new URL(expenseTransactionsHref(['c1'], period, null, true)!, 'https://x.test');
    expect(parent.searchParams.get('includeDescendants')).toBe('1');
    expect(parent.searchParams.getAll('categoryId')).toEqual(['c1']);
  });

  it('links the booked spending without a category, whatever the axis', () => {
    const url = new URL(uncategorizedTransactionsHref(period), 'https://x.test');
    expect(url.pathname).toBe('/budget/transactions');
    expect(url.searchParams.get('categorization')).toBe('NONE');
    expect(url.searchParams.getAll('nature')).toEqual(['EXPENSE', 'FEE', 'REFUND']);
    expect(url.searchParams.getAll('state')).toEqual(['BOOKED']);
    expect(url.searchParams.get('from')).toBe('2026-02-01');
    expect(url.searchParams.get('to')).toBe('2026-02-28');
    expect(url.searchParams.getAll('axis')).toEqual([]);
  });
});
