import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import english from '@/locales/en/translation.json';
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
    ['/budget/recurrences', '/budget'],
    ['/budget/categories', '/budget'],
    ['/budget/rules', '/budget'],
    ['/categories', '/budget'],
    ['/categories/rules', '/budget'],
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

describe('trail and active tab', () => {
  // The Vitest setup only loads the French dictionary.
  beforeAll(() => {
    i18n.addResourceBundle('en', 'translation', english);
  });
  const account = { label: 'Livret', pending: false };
  const contract = { label: 'Vie', pending: false, kind: 'INSURANCE_CONTRACT' as const };
  const securities = { label: 'PEA', pending: false, kind: 'PORTFOLIO' as const };

  type Case = [string, Parameters<typeof breadcrumbItems>[2], string[], string[]];
  const cases: Case[] = [
    ['/budget', null, ['Budget'], ['Budget']],
    ['/budget/transactions', null, ['Budget', 'Transactions'], ['Budget', 'Transactions']],
    ['/budget/categories', null, ['Budget', 'Catégories'], ['Budget', 'Categories']],
    ['/budget/rules', null, ['Budget', 'Règles'], ['Budget', 'Rules']],
    ['/budget/recurrences', null, ['Budget', 'Récurrences'], ['Budget', 'Recurring transactions']],
    ['/budget/2026', null, ['Budget', '2026', 'Rapport'], ['Budget', '2026', 'Report']],
    ['/accounts', null, ['Comptes'], ['Accounts']],
    ['/accounts/groups', null, ['Comptes', 'Groupes'], ['Accounts', 'Groups']],
    [`/accounts/${ID}`, account, ['Comptes', 'Livret'], ['Accounts', 'Livret']],
    [`/accounts/${ID}?tab=account`, account, ['Comptes', 'Livret'], ['Accounts', 'Livret']],
    [`/accounts/${ID}?tab=bogus`, account, ['Comptes', 'Livret'], ['Accounts', 'Livret']],
    [
      `/accounts/${ID}?tab=operations`,
      account,
      ['Comptes', 'Livret', 'Opérations'],
      ['Accounts', 'Livret', 'Operations'],
    ],
    [
      `/accounts/${ID}?month=2026-09`,
      account,
      ['Comptes', 'Livret', 'Opérations'],
      ['Accounts', 'Livret', 'Operations'],
    ],
    [
      `/accounts/${ID}?tab=balance`,
      account,
      ['Comptes', 'Livret', 'Solde'],
      ['Accounts', 'Livret', 'Balance'],
    ],
    [`/portfolios/${ID}`, securities, ['Comptes', 'PEA'], ['Accounts', 'PEA']],
    [
      `/portfolios/${ID}?tab=positions&asOf=2026-04-01`,
      securities,
      ['Comptes', 'PEA', 'Positions'],
      ['Accounts', 'PEA', 'Positions'],
    ],
    [
      `/portfolios/${ID}?tab=cash`,
      securities,
      ['Comptes', 'PEA', 'Opérations'],
      ['Accounts', 'PEA', 'Operations'],
    ],
    [
      `/portfolios/${ID}?tab=allocation`,
      securities,
      ['Comptes', 'PEA', 'Positions'],
      ['Accounts', 'PEA', 'Positions'],
    ],
    [`/portfolios/${ID}?tab=contract`, securities, ['Comptes', 'PEA'], ['Accounts', 'PEA']],
    [
      `/portfolios/${ID}?tab=valuations`,
      securities,
      ['Comptes', 'PEA', 'Valorisations'],
      ['Accounts', 'PEA', 'Valuations'],
    ],
    [
      `/portfolios/${ID}?tab=performance`,
      securities,
      ['Comptes', 'PEA', 'Performance'],
      ['Accounts', 'PEA', 'Performance'],
    ],
    [
      `/portfolios/${ID}?tab=allocation`,
      contract,
      ['Comptes', 'Vie', 'Supports'],
      ['Accounts', 'Vie', 'Supports'],
    ],
    [
      `/portfolios/${ID}?tab=contract`,
      contract,
      ['Comptes', 'Vie', 'Contrat'],
      ['Accounts', 'Vie', 'Contract'],
    ],
    ['/investments', null, ['Investissements'], ['Investments']],
    [
      '/investments/instruments',
      null,
      ['Investissements', 'Instruments'],
      ['Investments', 'Instruments'],
    ],
    [
      `/investments/instruments/${ID}`,
      { label: 'ETF', pending: false },
      ['Investissements', 'Instruments', 'ETF'],
      ['Investments', 'Instruments', 'ETF'],
    ],
    ['/parameters/interface', null, ['Paramètres'], ['Settings']],
    ['/parameters/profile', null, ['Paramètres', 'Profil'], ['Settings', 'Profile']],
    ['/parameters/catalog', null, ['Paramètres', 'Catalogue'], ['Settings', 'Catalog']],
    ['/parameters/product-models', null, ['Paramètres', 'Modèles'], ['Settings', 'Models']],
    [
      '/parameters/metric-policy',
      null,
      ['Paramètres', 'Politique d’indicateurs'],
      ['Settings', 'Metric policy'],
    ],
  ];

  const items = (url: string, entity: Case[1], locale: string) => {
    const [path, search = ''] = url.split('?');
    return breadcrumbItems(path!, i18n.getFixedT(locale), entity, locale, search);
  };

  it.each(cases)('ends %s with the active tab', (url, entity, french, english) => {
    for (const [locale, labels] of [
      ['fr', french],
      ['en', english],
    ] as const) {
      const trail = items(url, entity, locale);
      expect(trail.slice(1).map((item) => item.label)).toEqual(labels);
      expect(trail.at(-1)?.href).toBeUndefined();
      expect(trail.slice(0, -1).every((item) => item.href)).toBe(true);
    }
  });

  it.each([
    [`/accounts/${ID}?tab=balance`, `/accounts/${ID}`],
    [`/portfolios/${ID}?tab=operations`, `/portfolios/${ID}`],
  ])('links the object of %s to its default tab', (url, href) => {
    expect(items(url, account, 'fr').at(-2)?.href).toBe(href);
  });

  it('shows the tab beside a pending account as soon as the URL names it', () => {
    const trail = items(`/portfolios/${ID}?tab=positions`, null, 'fr');
    expect(trail.slice(-2)).toMatchObject([{ pending: true }, { label: 'Positions' }]);
  });

  it('keeps the back arrow on the list for a non default tab', () => {
    const path = `/portfolios/${ID}`;
    expect(detailBackTarget(items(`${path}?tab=operations`, securities, 'fr'), path)?.href).toBe(
      '/accounts',
    );
  });
});
