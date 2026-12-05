import type { CatalogEntry } from './catalog';
import type { Fixtures } from './fixtures';
import { parisMonthsAgo, parisToday } from './dates';

const year = () => parisToday().slice(0, 4);
const previousMonth = () => `/budget/${parisMonthsAgo(1).replace('-', '/')}`;

function fixed(path: string, audits?: CatalogEntry['audits']): CatalogEntry {
  return { id: path, route: () => path, audits };
}

function detail(key: keyof Fixtures, tab?: string, audits?: CatalogEntry['audits']): CatalogEntry {
  const base = {
    account: '/accounts/:account',
    portfolio: '/portfolios/:portfolio',
    insurance: '/insurance/:insurance',
    instrument: '/investments/instruments/:instrument',
  }[key];
  const query = tab ? `?tab=${tab}` : '';
  return { id: `${base}${query}`, route: (fixtures) => `${fixtures[key]}${query}`, audits };
}

const TABS = ['account', 'operations', 'positions', 'valuations'];

export const routeEntries: CatalogEntry[] = [
  fixed('/'),
  fixed('/accounts'),
  fixed('/accounts/groups'),
  fixed('/accounts/emergency-fund'),
  detail('account'),
  detail('account', 'balance', ['layout']),
  detail('account', 'operations'),
  fixed('/parameters/catalog'),
  fixed('/parameters/product-models'),
  fixed('/budget/transactions'),
  fixed('/budget/transactions?period=month'),
  fixed('/budget/transactions?direction=OUTFLOW'),
  fixed('/budget/categories'),
  fixed('/budget/rules'),
  fixed('/budget/recurrences'),
  fixed('/budget', ['a11y']),
  { id: '/budget/:year/:month', route: previousMonth },
  { id: '/budget/:year', route: () => `/budget/${year()}` },
  { id: '/budget/:year?view=multi', route: () => `/budget/${year()}?view=multi` },
  { id: '/budget/:year/:month?panel=goals', route: () => `${previousMonth()}?panel=goals` },
  { id: '/budget/:year?panel=goals', route: () => `/budget/${year()}?panel=goals` },
  fixed('/investments'),
  fixed('/investments?view=asset'),
  fixed('/investments/instruments'),
  detail('instrument'),
  fixed('/parameters/interface'),
  fixed('/parameters/profile'),
  fixed('/parameters/metric-policy'),
  fixed('/settings/profile', ['a11y']),
  fixed('/settings/metric-policy', ['a11y']),
  fixed('/catalog', ['a11y']),
  fixed('/product-models', ['a11y']),
  detail('portfolio', undefined, ['layout']),
  ...TABS.map((tab) => detail('portfolio', tab)),
  detail('portfolio', 'performance', ['a11y']),
  ...[...TABS, 'performance', 'contract'].map((tab) => detail('insurance', tab, ['a11y'])),
];
