import { describe, expect, it, vi } from 'vitest';
import {
  buildAuthenticatedRoutes,
  matchAuthenticatedRoute,
  RENDERERS,
} from '@/AuthenticatedApp.routes';
import { normalizePath, resolveRoute, routeTable, type RouteTableId } from './routeTable';

vi.mock('@/features/dashboard/DashboardPage', () => ({ DashboardPage: () => null }));

const ID = '00000000-0000-7000-8000-000000000001';

const SAMPLES: Record<RouteTableId, string> = {
  dashboard: '/',
  legacyPortfolios: '/portfolios',
  legacyInstruments: '/portfolios/instruments',
  investments: '/investments',
  instruments: '/investments/instruments',
  instrument: `/investments/instruments/${ID}`,
  portfolioAccount: `/portfolios/${ID}`,
  accounts: '/accounts',
  accountGroups: '/accounts/groups',
  accountEmergencyFund: '/accounts/emergency-fund',
  account: `/accounts/${ID}`,
  categories: '/budget/categories',
  categorizationRules: '/budget/rules',
  legacyCategories: '/categories',
  legacyCategorizationRules: '/categories/rules',
  catalog: '/parameters/catalog',
  productModels: '/parameters/product-models',
  legacyCatalog: '/catalog',
  legacyProductModels: '/product-models',
  legacyInterface: '/settings/interface',
  legacyProfile: '/settings/profile',
  legacyMetricPolicy: '/settings/metric-policy',
  transactions: '/budget/transactions',
  legacyTransactions: '/transactions',
  legacyTransactionCategories: '/transactions/categories',
  legacyTransactionRules: '/transactions/categories/rules',
  legacyRecurrences: '/transactions/recurrences',
  recurrences: '/budget/recurrences',
  budget: '/budget',
  legacyBudgetPlans: `/budget/plans/${ID}`,
  legacyGoals: '/goals',
  budgetYear: '/budget/2026',
  legacyBudgetPlan: `/budget/${ID}`,
  budgetMonth: '/budget/2026/03',
  interface: '/parameters/interface',
  profile: '/parameters/profile',
  metricPolicy: '/parameters/metric-policy',
  notFound: '/budget/unknown',
};

const routes = buildAuthenticatedRoutes('Europe/Paris');
const matches = (path: string) => matchAuthenticatedRoute(routes, path);

describe('routeTable', () => {
  it.each(routeTable.map((entry) => [entry.id, entry] as const))(
    'serves its sample path with %s, unshadowed by an earlier entry',
    (id) => {
      const first = routeTable.find((entry) => entry.pattern.test(SAMPLES[id]));
      expect(first?.id).toBe(id);
    },
  );

  it('has one renderer per entry other than the dashboard, and no other', () => {
    const ids = routeTable.map((entry) => entry.id).filter((id) => id !== 'dashboard');
    expect(Object.keys(RENDERERS).sort()).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('aliases every legacy entry to a redirect-free entry', () => {
    for (const entry of routeTable) {
      if (!('alias' in entry)) continue;
      const target = routeTable.find((candidate) => candidate.id === entry.alias);
      expect(target, entry.id).toBeDefined();
      expect('alias' in target!, entry.id).toBe(false);
      expect(RENDERERS[entry.id].redirect, entry.id).toBe(true);
    }
  });

  it('resolves an unknown path to the not found page, with no destination', () => {
    for (const path of ['/unknown', `/accounts/${ID}/unknown`, '/budget/unknown']) {
      expect(resolveRoute(path).page, path).toMatchObject({
        titleKey: 'routes.notFound',
        nav: null,
      });
    }
  });

  it.each([`/accounts/${ID}`, `/portfolios/${ID}`, `/accounts/${ID.toUpperCase()}`])(
    'accepts the account route %s',
    (path) => {
      expect(matches(path)).not.toBeNull();
    },
  );

  it.each(['/accounts/abc', '/portfolios/abc', '/investments/instruments/abc'])(
    'refuses the identifier of %s',
    (path) => {
      expect(matches(path)).toBeNull();
      expect(resolveRoute(path).page.titleKey).toBe('routes.notFound');
    },
  );

  it.each(['03', '3', '-1'])('accepts the month route 2026/%s', (month) => {
    expect(matches(`/budget/2026/${month}`)?.match.slice(1)).toEqual(['2026', month]);
  });
});

describe('section trails', () => {
  it.each([
    ['/budget', ['navigation.budget']],
    ['/budget/transactions', ['navigation.budget', 'navigation.transactions']],
    ['/budget/categories', ['navigation.budget', 'routes.categories']],
    ['/budget/rules', ['navigation.budget', 'budget.followUp.rules']],
    ['/budget/recurrences', ['navigation.budget', 'routes.recurrences']],
    ['/accounts', ['navigation.accounts']],
    ['/accounts/groups', ['navigation.accounts', 'accounts.tabs.groups']],
    ['/accounts/emergency-fund', ['navigation.accounts', 'accounts.tabs.emergencyFund']],
    ['/investments', ['navigation.investments']],
    ['/investments/instruments', ['navigation.investments', 'investments.tabs.instruments']],
    ['/parameters/interface', ['navigation.settings']],
    ['/parameters/profile', ['navigation.settings', 'settings.tabs.profile']],
    ['/parameters/catalog', ['navigation.settings', 'settings.tabs.catalog']],
    ['/parameters/product-models', ['navigation.settings', 'settings.tabs.productModels']],
    ['/parameters/metric-policy', ['navigation.settings', 'settings.tabs.metricPolicy']],
  ])('names the section then the tab of %s, never a sibling tab', (path, keys) => {
    const { page, params } = resolveRoute(path);
    const trail = page.trail(params, { t: (key) => key, entity: null, locale: 'fr' });
    expect(trail.map((item) => item.label)).toEqual(keys);
  });
});

describe('normalizePath', () => {
  it.each([
    ['/', '/'],
    ['//', '/'],
    ['/accounts', '/accounts'],
    ['/accounts/', '/accounts'],
    ['/budget//', '/budget'],
    ['/budget/unknown/', '/budget/unknown'],
    ['/accounts/?tab=a/', '/accounts?tab=a/'],
    ['/investments/#top', '/investments#top'],
    ['/?q=1', '/?q=1'],
  ])('normalizes %s to %s', (path, expected) => {
    expect(normalizePath(path)).toBe(expected);
  });
});
