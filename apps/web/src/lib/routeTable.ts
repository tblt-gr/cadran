import type { AccountKind } from '@cadran/api-client';
import type { ParseKeys } from 'i18next';
import { capitalize, monthNumberName } from './monthLabel';

/**
 * The one description of every URL the authenticated shell serves. Rendering and
 * preload join it by id in AuthenticatedApp.routes; page title, active
 * destination and breadcrumb read it directly. Pure data: no React, no lazy import.
 */

export type NavId = 'home' | 'budget' | 'accounts' | 'investments' | 'settings';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  pending?: boolean;
}

export interface TrailContext {
  t: (key: ParseKeys) => string;
  /** Account or instrument label published by the page, null until it has one. */
  entity: { label: string | null; pending: boolean; kind?: AccountKind } | null;
  locale: string;
}

interface PageMeta {
  titleKey: ParseKeys;
  nav: NavId | null;
  /** Breadcrumb segments after Home; `params` are the pattern's groups. */
  trail: (params: readonly string[], context: TrailContext) => BreadcrumbItem[];
  /** A page about one account or instrument: it has a back arrow to its list. */
  detail?: boolean;
  /** Tabs chosen by `?tab=`: the breadcrumb adds the active one after the trail. */
  queryTabs?: 'account' | 'portfolio';
  alias?: never;
}

/** A legacy URL: same title, nav and trail as the entry it names. */
interface AliasMeta {
  alias: string;
  titleKey?: never;
  nav?: never;
  trail?: never;
  detail?: never;
  queryTabs?: never;
}

export type RouteMeta = {
  id: string;
  /** Matched against the whole normalized pathname; groups become params. */
  pattern: RegExp;
} & (PageMeta | AliasMeta);

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';

const uuidRoute = (prefix: string) => new RegExp(`^${prefix}/(${UUID_PATTERN})$`, 'i');

type Segment = readonly [labelKey: ParseKeys, href?: string];

const ACCOUNTS: Segment = ['navigation.accounts', '/accounts'];
const INVESTMENTS: Segment = ['navigation.investments', '/investments'];
const INSTRUMENTS: Segment = ['investments.tabs.instruments', '/investments/instruments'];
const BUDGET: Segment = ['navigation.budget', '/budget'];
const SETTINGS: Segment = ['navigation.settings', '/parameters/interface'];

const translate = (t: TrailContext['t'], segments: readonly Segment[]): BreadcrumbItem[] =>
  segments.map(([labelKey, href]) => ({ label: t(labelKey), href }));

const fixed =
  (...segments: Segment[]) =>
  (_params: readonly string[], { t }: TrailContext) =>
    translate(t, segments);

/** The account item of both account pages; its address is the default tab of the page. */
function accountTrail(basePath: '/accounts' | '/portfolios') {
  return ([accountId]: readonly string[], { t, entity }: TrailContext): BreadcrumbItem[] => {
    const label =
      entity?.label ??
      t(entity?.pending === false ? 'breadcrumb.account' : 'breadcrumb.loadingAccount');
    return [
      ...translate(t, [ACCOUNTS]),
      { label, href: `${basePath}/${accountId}`, pending: entity?.pending !== false },
    ];
  };
}

function instrumentTrail(_params: readonly string[], { t, entity }: TrailContext) {
  return [
    ...translate(t, [INVESTMENTS, INSTRUMENTS]),
    { label: entity?.label ?? 'Instrument', pending: entity?.pending !== false },
  ];
}

function yearItem(year: string): BreadcrumbItem {
  return { label: year, href: `/budget/${year}` };
}

/** A month outside 1..12 is about to be redirected: its trail stops at the year. */
function monthTrail([year, month]: readonly string[], { t, locale }: TrailContext) {
  const trail = [...translate(t, [BUDGET]), yearItem(year!)];
  const number = Number(month);
  if (number >= 1 && number <= 12) {
    trail.push({ label: capitalize(monthNumberName(number, locale), locale) });
  }
  return trail;
}

const NOT_FOUND = {
  id: 'notFound',
  // The only unknown paths with their own entry; every other one falls back to it.
  pattern: /^\/budget\//,
  titleKey: 'routes.notFound',
  nav: null,
  trail: fixed(['routes.notFound']),
} as const satisfies RouteMeta;

/** Checked in order, first match wins. */
export const routeTable = [
  { id: 'dashboard', pattern: /^\/$/, titleKey: 'navigation.home', nav: 'home', trail: () => [] },
  // The investments overview was merged into the accounts overview.
  { id: 'legacyPortfolios', pattern: /^\/portfolios$/, alias: 'accounts' },
  { id: 'legacyInstruments', pattern: /^\/portfolios\/instruments$/, alias: 'instruments' },
  {
    id: 'investments',
    pattern: /^\/investments$/,
    titleKey: 'navigation.investments',
    nav: 'investments',
    trail: fixed(INVESTMENTS),
  },
  {
    id: 'instruments',
    pattern: /^\/investments\/instruments$/,
    titleKey: 'routes.instruments',
    nav: 'investments',
    trail: fixed(INVESTMENTS, INSTRUMENTS),
  },
  {
    id: 'instrument',
    pattern: uuidRoute('/investments/instruments'),
    titleKey: 'navigation.investments',
    nav: 'investments',
    trail: instrumentTrail,
    detail: true,
  },
  {
    // Investment accounts are reached from the accounts overview.
    id: 'portfolioAccount',
    pattern: uuidRoute('/portfolios'),
    titleKey: 'routes.portfolioAccount',
    nav: 'accounts',
    trail: accountTrail('/portfolios'),
    queryTabs: 'portfolio',
    detail: true,
  },
  {
    id: 'accounts',
    pattern: /^\/accounts$/,
    titleKey: 'navigation.accounts',
    nav: 'accounts',
    trail: fixed(ACCOUNTS),
  },
  {
    id: 'accountGroups',
    pattern: /^\/accounts\/groups$/,
    titleKey: 'navigation.accountGroups',
    nav: 'accounts',
    trail: fixed(ACCOUNTS, ['accounts.tabs.groups']),
  },
  {
    id: 'accountEmergencyFund',
    pattern: /^\/accounts\/emergency-fund$/,
    titleKey: 'navigation.accountEmergencyFund',
    nav: 'accounts',
    trail: fixed(ACCOUNTS, ['accounts.tabs.emergencyFund']),
  },
  {
    id: 'account',
    pattern: uuidRoute('/accounts'),
    titleKey: 'routes.accountDetail',
    nav: 'accounts',
    trail: accountTrail('/accounts'),
    queryTabs: 'account',
    detail: true,
  },
  // Transactions, categories and recurrences are reached from the Budget, which stays active.
  {
    id: 'categories',
    pattern: /^\/budget\/categories$/,
    titleKey: 'routes.categories',
    nav: 'budget',
    trail: fixed(BUDGET, ['routes.categories']),
  },
  {
    id: 'categorizationRules',
    pattern: /^\/budget\/rules$/,
    titleKey: 'routes.categorizationRules',
    nav: 'budget',
    trail: fixed(BUDGET, ['budget.followUp.rules']),
  },
  { id: 'legacyCategories', pattern: /^\/categories$/, alias: 'categories' },
  {
    id: 'legacyCategorizationRules',
    pattern: /^\/categories\/rules$/,
    alias: 'categorizationRules',
  },
  { id: 'legacyTransactions', pattern: /^\/transactions$/, alias: 'transactions' },
  {
    id: 'legacyTransactionCategories',
    pattern: /^\/transactions\/categories$/,
    alias: 'categories',
  },
  {
    id: 'legacyTransactionRules',
    pattern: /^\/transactions\/categories\/rules$/,
    alias: 'categorizationRules',
  },
  { id: 'legacyRecurrences', pattern: /^\/transactions\/recurrences$/, alias: 'recurrences' },
  {
    id: 'catalog',
    pattern: /^\/parameters\/catalog$/,
    titleKey: 'navigation.catalog',
    nav: 'settings',
    trail: fixed(SETTINGS, ['settings.tabs.catalog']),
  },
  {
    id: 'productModels',
    pattern: /^\/parameters\/product-models$/,
    titleKey: 'navigation.productModels',
    nav: 'settings',
    trail: fixed(SETTINGS, ['settings.tabs.productModels']),
  },
  { id: 'legacyCatalog', pattern: /^\/catalog$/, alias: 'catalog' },
  { id: 'legacyProductModels', pattern: /^\/product-models$/, alias: 'productModels' },
  { id: 'legacyInterface', pattern: /^\/settings\/interface$/, alias: 'interface' },
  { id: 'legacyProfile', pattern: /^\/settings\/profile$/, alias: 'profile' },
  { id: 'legacyMetricPolicy', pattern: /^\/settings\/metric-policy$/, alias: 'metricPolicy' },
  {
    id: 'transactions',
    pattern: /^\/budget\/transactions$/,
    titleKey: 'routes.transactions',
    nav: 'budget',
    trail: fixed(BUDGET, ['navigation.transactions']),
  },
  {
    id: 'recurrences',
    pattern: /^\/budget\/recurrences$/,
    titleKey: 'routes.recurrences',
    nav: 'budget',
    trail: fixed(BUDGET, ['routes.recurrences']),
  },
  {
    id: 'budget',
    pattern: /^\/budget$/,
    titleKey: 'navigation.budget',
    nav: 'budget',
    trail: fixed(BUDGET),
  },
  // Budget plans, targets and goals became a panel of the monthly budget.
  { id: 'legacyBudgetPlans', pattern: /^\/budget\/plans(?:\/[^/]+)?$/, alias: 'budget' },
  { id: 'legacyGoals', pattern: /^\/goals$/, alias: 'budget' },
  {
    id: 'budgetYear',
    pattern: /^\/budget\/(\d{4})$/,
    titleKey: 'routes.annualReport',
    nav: 'budget',
    trail: ([year], { t }) => [
      ...translate(t, [BUDGET]),
      yearItem(year!),
      ...translate(t, [['routes.annualReport']]),
    ],
  },
  { id: 'legacyBudgetPlan', pattern: uuidRoute('/budget'), alias: 'budget' },
  {
    id: 'budgetMonth',
    pattern: /^\/budget\/(\d{4})\/(-?\d+)$/,
    titleKey: 'navigation.budget',
    nav: 'budget',
    trail: monthTrail,
  },
  {
    id: 'interface',
    pattern: /^\/parameters\/interface$/,
    titleKey: 'navigation.settings',
    nav: 'settings',
    trail: fixed(SETTINGS),
  },
  {
    id: 'profile',
    pattern: /^\/parameters\/profile$/,
    titleKey: 'navigation.settings',
    nav: 'settings',
    trail: fixed(SETTINGS, ['settings.tabs.profile']),
  },
  {
    id: 'metricPolicy',
    pattern: /^\/parameters\/metric-policy$/,
    titleKey: 'routes.metricPolicy',
    nav: 'settings',
    trail: fixed(SETTINGS, ['settings.tabs.metricPolicy']),
  },
  NOT_FOUND,
] as const satisfies readonly RouteMeta[];

export type RouteTableId = (typeof routeTable)[number]['id'];

const entries: readonly RouteMeta[] = routeTable;

export interface ResolvedRoute {
  page: PageMeta;
  params: string[];
}

/** What a normalized path shows; an alias resolves to its target, an unknown path to not found. */
export function resolveRoute(path: string): ResolvedRoute {
  for (const entry of entries) {
    const match = entry.pattern.exec(path);
    if (!match) continue;
    if (entry.alias === undefined) return { page: entry, params: match.slice(1) };
    const target = entries.find((candidate) => candidate.id === entry.alias);
    if (target && target.alias === undefined) return { page: target, params: [] };
    break;
  }
  return { page: NOT_FOUND, params: [] };
}

/**
 * Removes trailing slashes of the pathname, except for the root; a query or hash is kept.
 * The result is only matched against the table, never used as a redirect target.
 */
export function normalizePath(path: string): string {
  const suffixStart = path.search(/[?#]/);
  const pathnameEnd = suffixStart === -1 ? path.length : suffixStart;
  let end = pathnameEnd;
  // A loop rather than /\/+$/, which backtracks quadratically on a hostile address.
  while (end > 1 && path[end - 1] === '/') end -= 1;
  return path.slice(0, end) + path.slice(pathnameEnd);
}
