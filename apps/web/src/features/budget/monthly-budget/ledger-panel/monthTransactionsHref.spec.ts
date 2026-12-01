import { describe, expect, it } from 'vitest';
import { monthTransactionsHref } from './monthTransactionsHref';

describe('monthTransactionsHref', () => {
  it('lists the income transactions on income categories over the month', () => {
    expect(monthTransactionsHref('income', '2026-10', null)).toBe(
      '/budget/transactions?nature=INCOME&categoryType=INCOME&period=month&month=2026-10&budgetMonth=2026-10',
    );
  });

  it('lists expenses, fees and refunds on expense categories over the month', () => {
    expect(monthTransactionsHref('expense', '2026-10', null)).toBe(
      '/budget/transactions?nature=EXPENSE&nature=FEE&nature=REFUND&categoryType=EXPENSE&period=month&month=2026-10&budgetMonth=2026-10',
    );
  });

  it('adds the selected axis to the expense link only', () => {
    expect(monthTransactionsHref('expense', '2026-10', 'ESSENTIAL')).toBe(
      '/budget/transactions?nature=EXPENSE&nature=FEE&nature=REFUND&categoryType=EXPENSE&axis=ESSENTIAL&period=month&month=2026-10&budgetMonth=2026-10&budgetAxis=ESSENTIAL',
    );
    expect(
      new URL(
        monthTransactionsHref('income', '2026-10', 'ESSENTIAL'),
        'https://cadran.test',
      ).searchParams.has('axis'),
    ).toBe(false);
  });

  it('lists the transfers of the month without a category filter', () => {
    expect(monthTransactionsHref('account', '2026-10', null)).toBe(
      '/budget/transactions?nature=TRANSFER&period=month&month=2026-10&budgetMonth=2026-10',
    );
  });
});
