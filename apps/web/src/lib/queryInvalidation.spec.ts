import type { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from './queryClient';
import { QUERY_FAMILIES, type QueryFamily } from './queryFamilies';
import {
  invalidateAccountReads,
  invalidateClassificationReads,
  invalidateGroupReads,
  invalidateLedgerReads,
  invalidatePortfolioReads,
  invalidateRecordedBalanceReads,
  invalidateUpcomingReads,
} from './queryInvalidation';

const ACCOUNT = 'account-1';

function seeded(): QueryClient {
  const client = createQueryClient();
  for (const family of QUERY_FAMILIES) client.setQueryData([family, ACCOUNT], {});
  return client;
}

function invalidated(client: QueryClient, accountId = ACCOUNT): QueryFamily[] {
  return QUERY_FAMILIES.filter(
    (family) => client.getQueryState([family, accountId])?.isInvalidated,
  );
}

const MONTHLY = [
  'monthly-flow',
  'monthly-kpi-explanation',
  'monthly-ledger',
  'monthly-ledger-movements',
  'monthly-recap',
  'monthly-report',
] as const;
const YEARLY = [
  'annual-report',
  'annual-report-explanation',
  'multi-year-report',
  'period-flow',
] as const;
const PORTFOLIO = [
  'holdings',
  'instrument-holding',
  'life-insurance-summary',
  'portfolio-allocation',
  'portfolio-operations',
  'portfolio-performance',
  'portfolio-performance-annual',
  'portfolio-summary',
  'portfolio-transfer-candidates',
  'portfolio-valuation-history',
] as const;
const LEDGER: QueryFamily[] = [
  'account',
  'account-balances',
  'account-group-parent-candidates',
  'account-groups',
  'account-reconciliation',
  'account-rule-overrides',
  'account-rules',
  'account-valuation-history',
  'accounts',
  'goal-evaluations',
  'monthly-bounds',
  'net-worth',
  'net-worth-history',
  'period-status',
  'recurrence-occurrences',
  'recurrences',
  'transaction-accounts',
  'transaction-inspection',
  'transaction-reconciliation',
  'transaction-refundable',
  'transaction-suggestions',
  'transactions',
  'transactions-count',
  'transfer-workflow',
  ...MONTHLY,
  ...YEARLY,
  ...PORTFOLIO,
];
const GROUP: QueryFamily[] = [
  'account-groups',
  'accounts',
  'net-worth',
  'monthly-recap',
  'monthly-ledger',
  'annual-report-catalogue',
  ...YEARLY,
];
const PORTFOLIO_BASE: QueryFamily[] = [
  'account',
  'accounts',
  'monthly-bounds',
  'net-worth',
  'net-worth-history',
  ...PORTFOLIO,
];
const OPERATIONS: QueryFamily[] = [
  'full-surrender-positions',
  'life-insurance-contract',
  'portfolio-operation',
  'portfolio-operation-day',
  'portfolio-position-lots',
  'portfolio-positions',
];
const VALUATIONS: QueryFamily[] = ['portfolio-valuation', 'portfolio-valuations'];

const events: [string, (client: QueryClient) => Promise<void>, QueryFamily[]][] = [
  ['ledger', (client) => invalidateLedgerReads(client), LEDGER],
  [
    'account',
    invalidateAccountReads,
    [
      ...GROUP,
      'account',
      'goal-evaluations',
      'emergency-fund',
      'emergency-fund-policy',
      'holdings',
      'net-worth-history',
      'transaction-suggestions',
    ],
  ],
  ['group', invalidateGroupReads, GROUP],
  [
    'classification',
    invalidateClassificationReads,
    [
      'categories',
      'categorization-rules',
      'category-candidates',
      'category-default-axes',
      'category-impact',
      'goal-evaluations',
      'transaction-suggestions',
      'transactions',
      'transactions-count',
      ...MONTHLY,
      ...YEARLY,
    ],
  ],
  ['portfolio', (client) => invalidatePortfolioReads(client, ACCOUNT), PORTFOLIO_BASE],
  [
    'portfolio operation',
    (client) => invalidatePortfolioReads(client, ACCOUNT, { operations: true }),
    [...PORTFOLIO_BASE, ...OPERATIONS],
  ],
  [
    'portfolio valuation',
    (client) => invalidatePortfolioReads(client, ACCOUNT, { valuations: true }),
    [...PORTFOLIO_BASE, ...VALUATIONS],
  ],
  [
    'portfolio takeover',
    (client) =>
      invalidatePortfolioReads(client, ACCOUNT, {
        operations: true,
        valuations: true,
        takeover: true,
      }),
    [...PORTFOLIO_BASE, ...OPERATIONS, ...VALUATIONS, 'portfolio-takeover'],
  ],
  ['upcoming preference', invalidateUpcomingReads, ['goal-evaluations', ...MONTHLY]],
  [
    'refused balance',
    (client) => invalidateRecordedBalanceReads(client, ACCOUNT),
    ['account', 'account-balances', 'accounts'],
  ],
];

describe('query invalidation events', () => {
  it.each(events)('%s marks exactly its families', async (_name, run, expected) => {
    const client = seeded();

    await run(client);

    expect(invalidated(client)).toEqual([...new Set(expected)].sort());
  });

  it('leaves the account-keyed portfolio reads of another account alone', async () => {
    const client = createQueryClient();
    client.setQueryData(['portfolio-positions', 'other'], {});
    client.setQueryData(['portfolio-summary', 'other'], {});
    client.setQueryData(['portfolio-transfer-candidates', 'other'], {});

    await invalidatePortfolioReads(client, ACCOUNT, { operations: true });

    expect(client.getQueryState(['portfolio-positions', 'other'])?.isInvalidated).toBe(false);
    expect(client.getQueryState(['portfolio-summary', 'other'])?.isInvalidated).toBe(false);
    // A transfer linked here stops being a candidate everywhere.
    expect(client.getQueryState(['portfolio-transfer-candidates', 'other'])?.isInvalidated).toBe(
      true,
    );
  });

  it('hands the transactions family to the paging reload of the caller', async () => {
    const client = seeded();
    const reload = vi.fn(async () => undefined);

    await invalidateLedgerReads(client, reload);

    expect(reload).toHaveBeenCalledOnce();
    expect(invalidated(client)).toEqual(
      LEDGER.filter((family) => family !== 'transactions').sort(),
    );
  });
});
