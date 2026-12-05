import type { QueryClient } from '@tanstack/react-query';
import {
  ACCOUNT_FAMILIES,
  MONTHLY_REPORT_FAMILIES,
  PORTFOLIO_ACCOUNT_FAMILIES,
  PORTFOLIO_FAMILIES,
  PORTFOLIO_SHARED_FAMILIES,
  UPCOMING_FAMILIES,
  YEARLY_REPORT_FAMILIES,
  type QueryFamily,
} from './queryFamilies';

/**
 * One function per business event. Only mounted queries refetch and the others are marked stale,
 * so a wide list costs nothing on screens that do not show it. A failed refetch never rejects: the
 * write that triggered it is already committed.
 */
export async function invalidateFamilies(
  client: QueryClient,
  families: readonly QueryFamily[],
): Promise<void> {
  await Promise.all(families.map((family) => client.invalidateQueries({ queryKey: [family] })));
}

const LEDGER_FAMILIES: readonly QueryFamily[] = [
  'transactions',
  'transactions-count',
  'transaction-refundable',
  'transaction-accounts',
  'transaction-reconciliation',
  'transaction-inspection',
  'transaction-suggestions',
  'transfer-workflow',
  ...ACCOUNT_FAMILIES,
  'net-worth',
  'net-worth-history',
  ...MONTHLY_REPORT_FAMILIES,
  ...YEARLY_REPORT_FAMILIES,
  'period-status',
  'monthly-bounds',
  'goal-evaluations',
  'recurrences',
  'recurrence-occurrences',
  ...PORTFOLIO_FAMILIES,
];

/**
 * A transaction, transfer, refund, void, bulk edit, reconciliation, balance or materialisation.
 * A screen that pages transactions passes its own reload, which cuts the cursor chain back to the
 * first page and replaces the plain refetch of that family.
 */
export async function invalidateLedgerReads(
  client: QueryClient,
  reloadTransactions?: () => Promise<void>,
): Promise<void> {
  if (!reloadTransactions) return invalidateFamilies(client, LEDGER_FAMILIES);

  await Promise.all([
    reloadTransactions(),
    invalidateFamilies(
      client,
      LEDGER_FAMILIES.filter((family) => family !== 'transactions'),
    ),
  ]);
}

/** A balance write refused as stale or archived: what is on screen for that account is behind. */
export async function invalidateRecordedBalanceReads(
  client: QueryClient,
  accountId: string,
): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ['account', accountId] }),
    client.invalidateQueries({ queryKey: ['account-balances', accountId] }),
    invalidateFamilies(client, ['accounts']),
  ]);
}

/** Create, edit, archive and move of an account. */
export function invalidateAccountReads(client: QueryClient): Promise<void> {
  return invalidateFamilies(client, [
    'accounts',
    'account',
    'account-groups',
    'net-worth',
    'net-worth-history',
    'monthly-recap',
    'monthly-ledger',
    ...YEARLY_REPORT_FAMILIES,
    'annual-report-catalogue',
    'goal-evaluations',
    // The fund is backed by flagged accounts: any account write can change it.
    'emergency-fund',
    'emergency-fund-policy',
    'holdings',
    'transaction-suggestions',
  ]);
}

/** A group write or move. */
export function invalidateGroupReads(client: QueryClient): Promise<void> {
  return invalidateFamilies(client, [
    'account-groups',
    'accounts',
    'net-worth',
    'monthly-recap',
    'monthly-ledger',
    ...YEARLY_REPORT_FAMILIES,
    'annual-report-catalogue',
  ]);
}

/** A category or categorization rule write: history is classified differently. */
export function invalidateClassificationReads(client: QueryClient): Promise<void> {
  return invalidateFamilies(client, [
    'categories',
    'category-impact',
    'category-candidates',
    'category-default-axes',
    'categorization-rules',
    'transactions',
    'transactions-count',
    'transaction-suggestions',
    ...MONTHLY_REPORT_FAMILIES,
    ...YEARLY_REPORT_FAMILIES,
    'goal-evaluations',
  ]);
}

/** An operation, valuation, takeover or life insurance write on one account. */
export async function invalidatePortfolioReads(
  client: QueryClient,
  accountId: string,
  {
    operations = false,
    valuations = false,
    takeover = false,
  }: { operations?: boolean; valuations?: boolean; takeover?: boolean } = {},
): Promise<void> {
  const scoped: QueryFamily[] = [...PORTFOLIO_ACCOUNT_FAMILIES, 'account'];
  const shared: QueryFamily[] = [
    ...PORTFOLIO_SHARED_FAMILIES,
    'accounts',
    'net-worth',
    'net-worth-history',
    'monthly-bounds',
  ];
  if (operations) {
    scoped.push(
      'portfolio-positions',
      'portfolio-position-lots',
      'full-surrender-positions',
      'life-insurance-contract',
      'portfolio-operation-day',
    );
    shared.push('portfolio-operation');
  }
  if (valuations) {
    scoped.push('portfolio-valuations');
    shared.push('portfolio-valuation');
  }
  if (takeover) scoped.push('portfolio-takeover');

  await Promise.all([
    ...scoped.map((family) => client.invalidateQueries({ queryKey: [family, accountId] })),
    invalidateFamilies(client, shared),
  ]);
}

/** The language changed: these reads carry labels the server wrote in the former one. */
export function invalidateServerTextReads(client: QueryClient): Promise<void> {
  return invalidateFamilies(client, ['monthly-flow', 'period-flow']);
}

/** The "include upcoming" preference changed. */
export function invalidateUpcomingReads(client: QueryClient): Promise<void> {
  return invalidateFamilies(client, UPCOMING_FAMILIES);
}
