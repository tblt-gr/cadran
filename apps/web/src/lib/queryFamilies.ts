/**
 * Every first segment of a query key. A query keeps its literal segment; invalidation takes its
 * names from here, so a typo fails type-checking and `sourceGuard.spec.ts` catches a drift.
 */
export const QUERY_FAMILIES = [
  'account',
  'account-balances',
  'account-group-parent-candidates',
  'account-groups',
  'account-reconciliation',
  'account-rule-overrides',
  'account-rules',
  'account-valuation-history',
  'accounts',
  'annual-report',
  'annual-report-catalogue',
  'annual-report-explanation',
  'annual-report-preferences',
  'categories',
  'categorization-rules',
  'category-candidates',
  'category-default-axes',
  'category-impact',
  'emergency-fund',
  'emergency-fund-policy',
  'euro-fund-picker',
  'foundation-status',
  'full-surrender-positions',
  'goal',
  'goal-accounts',
  'goal-evaluations',
  'goal-versions',
  'goals',
  'holdings',
  'instrument',
  'instrument-holding',
  'instrument-picker',
  'instruments',
  'interface-preferences',
  'life-insurance-contract',
  'life-insurance-summary',
  'metric-policies',
  'monthly-bounds',
  'monthly-budget-movement',
  'monthly-budget-movement-account',
  'monthly-flow',
  'monthly-kpi-explanation',
  'monthly-ledger',
  'monthly-ledger-movements',
  'monthly-recap',
  'monthly-recap-preferences',
  'monthly-report',
  'multi-year-report',
  'net-worth',
  'net-worth-history',
  'operation-filter-instrument',
  'owner-profile',
  'period-flow',
  'period-status',
  'portfolio-allocation',
  'portfolio-operation',
  'portfolio-operation-day',
  'portfolio-operation-preview',
  'portfolio-operations',
  'portfolio-performance',
  'portfolio-performance-annual',
  'portfolio-position-lots',
  'portfolio-positions',
  'portfolio-summary',
  'portfolio-takeover',
  'portfolio-takeover-preview',
  'portfolio-transfer-candidates',
  'portfolio-valuation',
  'portfolio-valuation-draft',
  'portfolio-valuation-history',
  'portfolio-valuations',
  'product',
  'product-model',
  'product-models',
  'products',
  'recurrence-candidates',
  'recurrence-occurrences',
  'recurrences',
  'reference-assets',
  'session',
  'transaction-accounts',
  'transaction-inspection',
  'transaction-reconciliation',
  'transaction-refundable',
  'transaction-suggestions',
  'transactions',
  'transactions-count',
  'transfer-workflow',
] as const;

export type QueryFamily = (typeof QUERY_FAMILIES)[number];

/** Every read family whose key carries `includeUpcoming`, or whose figures follow that setting. */
export const UPCOMING_FAMILIES = [
  'goal-evaluations',
  'monthly-flow',
  'monthly-kpi-explanation',
  'monthly-ledger',
  'monthly-ledger-movements',
  'monthly-recap',
  'monthly-report',
] as const satisfies readonly QueryFamily[];

export const ACCOUNT_FAMILIES = [
  'account',
  'account-balances',
  'account-group-parent-candidates',
  'account-groups',
  'account-reconciliation',
  'account-rule-overrides',
  'account-rules',
  'account-valuation-history',
  'accounts',
] as const satisfies readonly QueryFamily[];

export const MONTHLY_REPORT_FAMILIES = [
  'monthly-flow',
  'monthly-kpi-explanation',
  'monthly-ledger',
  'monthly-ledger-movements',
  'monthly-recap',
  'monthly-report',
] as const satisfies readonly QueryFamily[];

export const YEARLY_REPORT_FAMILIES = [
  'annual-report',
  'annual-report-explanation',
  'multi-year-report',
  'period-flow',
] as const satisfies readonly QueryFamily[];

/** Portfolio reads whose second key segment is the account id. */
export const PORTFOLIO_ACCOUNT_FAMILIES = [
  'life-insurance-summary',
  'portfolio-allocation',
  'portfolio-operations',
  'portfolio-performance',
  'portfolio-performance-annual',
  'portfolio-summary',
  'portfolio-valuation-history',
] as const satisfies readonly QueryFamily[];

/**
 * Portfolio reads that span accounts. A transfer linked on one account stops being a candidate on
 * every other, so the candidates are never narrowed.
 */
export const PORTFOLIO_SHARED_FAMILIES = [
  'holdings',
  'instrument-holding',
  'portfolio-transfer-candidates',
] as const satisfies readonly QueryFamily[];

export const PORTFOLIO_FAMILIES = [
  ...PORTFOLIO_ACCOUNT_FAMILIES,
  ...PORTFOLIO_SHARED_FAMILIES,
] as const satisfies readonly QueryFamily[];
