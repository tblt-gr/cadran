import { describe, expect, it } from 'vitest';
import { getRouteTitleKey, navigationItems } from './navigation';

describe('navigationItems', () => {
  it('orders the five destinations shared by the sidebar and the mobile bar', () => {
    expect(navigationItems.map((item) => item.href)).toEqual([
      '/',
      '/budget',
      '/accounts',
      '/investments',
      '/parameters/interface',
    ]);
  });

  it.each([
    ['/accounts/00000000-0000-7000-8000-000000000001', '/accounts'],
    ['/accounts/groups', '/accounts'],
    ['/portfolios/00000000-0000-7000-8000-000000000001', '/accounts'],
    ['/investments', '/investments'],
    ['/investments/instruments', '/investments'],
    ['/budget/2026', '/budget'],
    ['/budget/2026/10', '/budget'],
    ['/budget/transactions', '/budget'],
    ['/budget/categories', '/budget'],
    ['/budget/rules', '/budget'],
    ['/budget/recurrences', '/budget'],
    ['/transactions', '/budget'],
    ['/transactions/recurrences', '/budget'],
    ['/parameters/metric-policy', '/parameters/interface'],
  ])('selects only %s parent %s', (path, parent) => {
    expect(navigationItems.filter((item) => item.match(path)).map((item) => item.href)).toEqual([
      parent,
    ]);
  });

  it.each([
    '/unknown',
    '/transactions/unknown',
    '/budget/transactions/unknown',
    '/accounts/00000000-0000-7000-8000-000000000001/unknown',
    '/accounts/not-a-uuid',
    '/portfolios/not-a-uuid',
    '/budget/unknown',
    '/parameters/unknown',
    '/life-insurance/00000000-0000-7000-8000-000000000001',
    '/reports',
    '/reports/annual/2026',
  ])('does not select a destination for unrelated route %s', (path) => {
    expect(navigationItems.some((item) => item.match(path))).toBe(false);
  });

  it('keeps Transactions out of the primary navigation and under Budget', () => {
    const budget = navigationItems.find((item) => item.href === '/budget');

    expect(navigationItems.some((item) => item.href === '/budget/transactions')).toBe(false);
    expect(navigationItems.some((item) => item.href === '/categories')).toBe(false);
    expect(budget?.match('/budget/transactions')).toBe(true);
    expect(budget?.match('/transactions/unknown')).toBe(false);
    expect(getRouteTitleKey('/budget/transactions')).toBe('routes.transactions');
    expect(getRouteTitleKey('/budget/recurrences')).toBe('routes.recurrences');
    expect(getRouteTitleKey('/budget/categories')).toBe('routes.categories');
    expect(getRouteTitleKey('/budget/rules')).toBe('routes.categorizationRules');
  });

  it('titles the metric policy page while keeping it under Settings', () => {
    expect(getRouteTitleKey('/parameters/metric-policy')).toBe('routes.metricPolicy');
    expect(
      navigationItems
        .find((item) => item.href === '/parameters/interface')
        ?.match('/parameters/metric-policy'),
    ).toBe(true);
  });

  it('titles a portfolio account page apart from the investments pages', () => {
    expect(getRouteTitleKey('/portfolios/00000000-0000-7000-8000-000000000001')).toBe(
      'routes.portfolioAccount',
    );
    expect(getRouteTitleKey('/investments/instruments')).toBe('routes.instruments');
    expect(getRouteTitleKey('/investments')).toBe('navigation.investments');
  });
});
