import { describe, expect, it } from 'vitest';
import { backTarget, breadcrumbItems, detailBackTarget } from './breadcrumbRoutes';

const t = ((key: string) =>
  ({
    'breadcrumb.home': 'Accueil',
    'navigation.accounts': 'Comptes',
    'navigation.investments': 'Investissements',
    'navigation.transactions': 'Transactions',
    'navigation.budget': 'Budget',
    'navigation.settings': 'Paramètres',
  })[key] ?? key) as Parameters<typeof breadcrumbItems>[1];

const parentHref = (path: string, account: Parameters<typeof breadcrumbItems>[2] = null) =>
  backTarget(breadcrumbItems(path, t, account), path)?.href ?? null;

const ID = '00000000-0000-7000-8000-000000000001';

describe('backTarget', () => {
  it.each([
    ['/', null],
    ['/accounts', '/'],
    ['/accounts/groups', '/accounts'],
    ['/investments', '/'],
    ['/investments/instruments', '/investments'],
    ['/budget', '/'],
    ['/budget/transactions', '/budget'],
    ['/budget/recurrences', '/budget/transactions'],
    ['/budget/categories', '/budget/transactions'],
    ['/budget/rules', '/budget/categories'],
    ['/categories', '/budget/transactions'],
    ['/categories/rules', '/budget/categories'],
    ['/budget/2026', '/budget'],
    ['/budget/2026/03', '/budget/2026'],
    ['/parameters/interface', '/'],
    ['/parameters/profile', '/'],
    ['/parameters/metric-policy', '/'],
    ['/parameters/catalog', '/'],
    ['/parameters/product-models', '/'],
    ['/unknown', '/'],
  ])('goes from %s to %s', (path, expected) => {
    expect(parentHref(path)).toBe(expected);
  });

  it('goes from an account or an instrument to its list', () => {
    expect(parentHref(`/accounts/${ID}`, { label: 'Livret', pending: false })).toBe('/accounts');
    expect(parentHref(`/portfolios/${ID}`, { label: 'PEA', pending: false })).toBe('/accounts');
    expect(parentHref(`/investments/instruments/${ID}`, { label: 'ETF', pending: true })).toBe(
      '/investments/instruments',
    );
  });
});

describe('detailBackTarget', () => {
  const detail = (path: string) =>
    detailBackTarget(breadcrumbItems(path, t, { label: 'X', pending: false }), path)?.href ?? null;

  it.each([
    [`/accounts/${ID}`, '/accounts'],
    [`/portfolios/${ID}`, '/accounts'],
    [`/investments/instruments/${ID}`, '/investments/instruments'],
  ])('goes from the detail page %s to %s', (path, expected) => {
    expect(detail(path)).toBe(expected);
  });

  it.each([
    '/',
    '/accounts',
    '/accounts/groups',
    '/investments',
    '/investments/instruments',
    '/budget',
    '/budget/2026',
    '/budget/2026/03',
    '/budget/transactions',
    '/budget/rules',
    '/parameters/profile',
    '/portfolios/instruments',
    '/accounts/not-a-uuid',
    '/unknown',
  ])('has no arrow on %s', (path) => {
    expect(detail(path)).toBeNull();
  });
});

describe('month trail', () => {
  const trail = (path: string) => breadcrumbItems(path, t, null, 'fr').map((item) => item.label);

  it.each(['/budget/2026/03', '/budget/2026/3'])('names the month of %s', (path) => {
    expect(trail(path)).toEqual(['Accueil', 'Budget', '2026', 'Mars']);
  });

  it.each(['/budget/2026/0', '/budget/2026/13', '/budget/2026/-1'])(
    'stops at the year while %s is being redirected',
    (path) => {
      expect(trail(path)).toEqual(['Accueil', 'Budget', '2026']);
    },
  );
});

describe('legacy URL trail', () => {
  it.each([
    ['/portfolios', '/accounts'],
    ['/portfolios/instruments', '/investments/instruments'],
    ['/categories', '/budget/categories'],
    ['/transactions', '/budget/transactions'],
    ['/transactions/categories', '/budget/categories'],
    ['/transactions/categories/rules', '/budget/rules'],
    ['/transactions/recurrences', '/budget/recurrences'],
    ['/catalog', '/parameters/catalog'],
    ['/settings/profile', '/parameters/profile'],
    ['/goals', '/budget'],
    ['/budget/plans', '/budget'],
  ])('shows %s as %s', (legacy, destination) => {
    expect(breadcrumbItems(legacy, t, null)).toEqual(breadcrumbItems(destination, t, null));
  });
});
