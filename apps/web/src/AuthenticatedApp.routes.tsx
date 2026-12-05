import type { ReactNode } from 'react';
import { RouteRedirect } from '@/components/layout/route-redirect/RouteRedirect';
import { BudgetRouteRedirect } from '@/features/budget/monthly-budget/BudgetRouteRedirect';
import { PlaceholderPage } from '@/features/not-found/PlaceholderPage';
import { lazyComponent } from '@/lib/lazyComponent';
import { normalizePath, routeTable, type RouteTableId } from '@/lib/routeTable';
import { workspaceToday } from '@/lib/workspaceTime';
import {
  annualHref,
  monthHref,
  resolveBudgetMonthRoute,
} from '@/features/budget/monthly-budget/budgetPeriod';

/** Not a route entry: the root path depends on the foundation probe and is rendered by AuthenticatedApp. */
export const DashboardPage = lazyComponent(
  () => import('@/features/dashboard/DashboardPage'),
  'DashboardPage',
);
const AccountsPage = lazyComponent(
  () => import('@/features/accounts/AccountsPage'),
  'AccountsPage',
);
const AccountDetailPage = lazyComponent(
  () => import('@/features/accounts/account-detail/AccountDetailPage'),
  'AccountDetailPage',
);
const AccountGroupsPage = lazyComponent(
  () => import('@/features/accounts/groups/AccountGroupsPage'),
  'AccountGroupsPage',
);
const EmergencyFundPage = lazyComponent(
  () => import('@/features/accounts/emergency-fund/EmergencyFundPage'),
  'EmergencyFundPage',
);
const ProductCatalogPage = lazyComponent(
  () => import('@/features/catalog/ProductCatalogPage'),
  'ProductCatalogPage',
);
const ProductModelsPage = lazyComponent(
  () => import('@/features/product-models/ProductModelsPage'),
  'ProductModelsPage',
);
const CategoryPage = lazyComponent(
  () => import('@/features/categories/CategoryPage'),
  'CategoryPage',
);
const CategorizationRulesPage = lazyComponent(
  () => import('@/features/categories/rules/CategorizationRulesPage'),
  'CategorizationRulesPage',
);
const TransactionsPage = lazyComponent(
  () => import('@/features/transactions/TransactionsPage'),
  'TransactionsPage',
);
const RecurrencesPage = lazyComponent(
  () => import('@/features/recurrences/RecurrencesPage'),
  'RecurrencesPage',
);
const MetricPolicyPage = lazyComponent(
  () => import('@/features/metric-policy/MetricPolicyPage'),
  'MetricPolicyPage',
);
const InterfaceSettingsPage = lazyComponent(
  () => import('@/features/settings/interface/InterfaceSettingsPage'),
  'InterfaceSettingsPage',
);
const ProfileSettingsPage = lazyComponent(
  () => import('@/features/settings/ProfileSettingsPage'),
  'ProfileSettingsPage',
);
const MonthlyBudgetPage = lazyComponent(
  () => import('@/features/budget/monthly-budget/MonthlyBudgetPage'),
  'MonthlyBudgetPage',
);
const BudgetYearPage = lazyComponent(
  () => import('@/features/budget/year/BudgetYearPage'),
  'BudgetYearPage',
);
const InvestmentsPage = lazyComponent(
  () => import('@/features/investments/InvestmentsPage'),
  'InvestmentsPage',
);
const InstrumentsPage = lazyComponent(
  () => import('@/features/investments/instruments/InstrumentsPage'),
  'InstrumentsPage',
);
const InstrumentSheetPage = lazyComponent(
  () => import('@/features/investments/instrument-sheet/InstrumentSheetPage'),
  'InstrumentSheetPage',
);
const PortfolioAccountPage = lazyComponent(
  () => import('@/features/portfolio/portfolio-account/PortfolioAccountPage'),
  'PortfolioAccountPage',
);

/** Goals live in a panel of the current month's budget; legacy goal and plan URLs land there. */
function GoalsPanelRedirect({ workspaceTimeZone }: { workspaceTimeZone: string }) {
  const month = workspaceToday(new Date(), workspaceTimeZone).slice(0, 7);
  return (
    <RouteRedirect
      keepParams={[]}
      statusKey="budget.monthly.loading"
      to={`${monthHref(month, null)}?panel=goals`}
    />
  );
}

export interface RouteDefinition {
  /** Matched with `.exec(path)` against the full pathname; capture groups become path params. */
  pattern: RegExp;
  /** Pure redirect: nothing to preview while the session is still being checked. */
  redirect?: boolean;
  /** Requests the page chunk ahead of its render; a redirect points at its destination page. */
  preload?: () => Promise<unknown>;
  render: (match: RegExpExecArray) => ReactNode;
}

interface RenderContext {
  /** The routes needing "today" resolve it in the workspace's own zone. */
  workspaceTimeZone: string;
  /** From the foundation status: `undefined` while it loads, `null` when it failed. */
  runningVersion?: string | null;
}

type Renderer = Omit<RouteDefinition, 'pattern' | 'render'> & {
  render: (match: RegExpExecArray, context: RenderContext) => ReactNode;
};

/** The dashboard depends on the foundation status query: AuthenticatedApp renders it. */
export type RouteId = Exclude<RouteTableId, 'dashboard'>;

/** A redirect to a fixed address, never one built from the URL. */
function redirectTo(to: string, preload?: Renderer['preload']): Renderer {
  return { preload, redirect: true, render: () => <RouteRedirect to={to} /> };
}

const goalsRedirect: Renderer = {
  preload: MonthlyBudgetPage.preload,
  redirect: true,
  render: (_match, { workspaceTimeZone }) => (
    <GoalsPanelRedirect workspaceTimeZone={workspaceTimeZone} />
  ),
};

/** One renderer per entry of the route table, checked in both directions by the compiler. */
export const RENDERERS: Record<RouteId, Renderer> = {
  // Bookmarks of the merged investments overview keep working.
  legacyPortfolios: redirectTo('/accounts', AccountsPage.preload),
  legacyInstruments: {
    preload: InstrumentsPage.preload,
    redirect: true,
    // Fixed target, only the instruments filters are carried over: no open redirect.
    render: () => <RouteRedirect keepParams={['q', 'status']} to="/investments/instruments" />,
  },
  investments: { preload: InvestmentsPage.preload, render: () => <InvestmentsPage /> },
  instruments: { preload: InstrumentsPage.preload, render: () => <InstrumentsPage /> },
  instrument: {
    preload: InstrumentSheetPage.preload,
    render: (match) => <InstrumentSheetPage key={match[1]} instrumentId={match[1]!} />,
  },
  portfolioAccount: {
    preload: PortfolioAccountPage.preload,
    render: (match) => <PortfolioAccountPage accountId={match[1]!} />,
  },
  accounts: { preload: AccountsPage.preload, render: () => <AccountsPage /> },
  accountGroups: { preload: AccountGroupsPage.preload, render: () => <AccountGroupsPage /> },
  accountEmergencyFund: { preload: EmergencyFundPage.preload, render: () => <EmergencyFundPage /> },
  account: {
    preload: AccountDetailPage.preload,
    render: (match) => <AccountDetailPage accountId={match[1]!} />,
  },
  categories: { preload: CategoryPage.preload, render: () => <CategoryPage /> },
  categorizationRules: {
    preload: CategorizationRulesPage.preload,
    render: () => <CategorizationRulesPage />,
  },
  legacyCategories: redirectTo('/budget/categories', CategoryPage.preload),
  legacyCategorizationRules: redirectTo('/budget/rules', CategorizationRulesPage.preload),
  legacyTransactions: redirectTo('/budget/transactions', TransactionsPage.preload),
  legacyTransactionCategories: redirectTo('/budget/categories', CategoryPage.preload),
  legacyTransactionRules: redirectTo('/budget/rules', CategorizationRulesPage.preload),
  legacyRecurrences: redirectTo('/budget/recurrences', RecurrencesPage.preload),
  catalog: { preload: ProductCatalogPage.preload, render: () => <ProductCatalogPage /> },
  productModels: { preload: ProductModelsPage.preload, render: () => <ProductModelsPage /> },
  legacyCatalog: redirectTo('/parameters/catalog', ProductCatalogPage.preload),
  legacyProductModels: redirectTo('/parameters/product-models', ProductModelsPage.preload),
  legacyInterface: redirectTo('/parameters/interface'),
  legacyProfile: redirectTo('/parameters/profile'),
  legacyMetricPolicy: redirectTo('/parameters/metric-policy'),
  transactions: { preload: TransactionsPage.preload, render: () => <TransactionsPage /> },
  recurrences: { preload: RecurrencesPage.preload, render: () => <RecurrencesPage /> },
  budget: {
    preload: MonthlyBudgetPage.preload,
    redirect: true,
    render: (_match, { workspaceTimeZone }) => (
      <BudgetRouteRedirect
        href={monthHref(workspaceToday(new Date(), workspaceTimeZone).slice(0, 7), null)}
      />
    ),
  },
  legacyBudgetPlans: goalsRedirect,
  legacyGoals: goalsRedirect,
  budgetYear: {
    preload: BudgetYearPage.preload,
    render: (match, { workspaceTimeZone }) => {
      const today = workspaceToday(new Date(), workspaceTimeZone);
      const currentYear = Number(today.slice(0, 4));
      const year = Number(match[1]);
      // An unknown year (before 1900 or in the future) is not an error worth showing:
      // land on the current year instead of the 422 state.
      if (!(year >= 1900 && year <= currentYear)) {
        return <RouteRedirect statusKey="reports.loading" to={annualHref(currentYear)} />;
      }
      return <BudgetYearPage today={today} year={year} />;
    },
  },
  legacyBudgetPlan: goalsRedirect,
  budgetMonth: {
    preload: MonthlyBudgetPage.preload,
    render: (match, { workspaceTimeZone }) => {
      const today = workspaceToday(new Date(), workspaceTimeZone);
      const resolved = resolveBudgetMonthRoute(match[1]!, match[2]!, today);
      return resolved.kind === 'redirect' ? (
        <BudgetRouteRedirect href={resolved.href} />
      ) : (
        <MonthlyBudgetPage periodKey={resolved.periodKey} />
      );
    },
  },
  interface: { preload: InterfaceSettingsPage.preload, render: () => <InterfaceSettingsPage /> },
  profile: {
    preload: ProfileSettingsPage.preload,
    render: (_match, { runningVersion }) => <ProfileSettingsPage runningVersion={runningVersion} />,
  },
  metricPolicy: { preload: MetricPolicyPage.preload, render: () => <MetricPolicyPage /> },
  notFound: { render: () => <PlaceholderPage /> },
};

/**
 * Every route this shell serves once authenticated, in the table's order. The dashboard ('/')
 * and unknown paths outside /budget match nothing and are rendered by the caller.
 * `runningVersion` is only shown by the profile settings.
 */
export function buildAuthenticatedRoutes(
  workspaceTimeZone: string,
  runningVersion?: string | null,
): RouteDefinition[] {
  const context: RenderContext = { workspaceTimeZone, runningVersion };
  return routeTable.flatMap(({ id, pattern }) => {
    if (id === 'dashboard') return [];
    const { redirect, preload, render } = RENDERERS[id];
    return [{ pattern, redirect, preload, render: (match) => render(match, context) }];
  });
}

/** First route whose pattern matches `path`, or null for the dashboard / 404 fallback. */
export function matchAuthenticatedRoute(
  routes: RouteDefinition[],
  path: string,
): { route: RouteDefinition; match: RegExpExecArray } | null {
  for (const route of routes) {
    const match = route.pattern.exec(path);
    if (match) return { route, match };
  }
  return null;
}

const preloadRoutes = buildAuthenticatedRoutes('UTC');

/**
 * Warms the page chunk of `path` (navigation intent, or the URL on first load)
 * so the render that needs it finds it ready. Unknown paths are ignored.
 */
export function preloadRoute(path: string): void {
  const normalized = normalizePath(path);
  if (normalized === '/') {
    void DashboardPage.preload();
    return;
  }
  void matchAuthenticatedRoute(preloadRoutes, normalized)?.route.preload?.();
}
