import { createQueryClient } from '@/lib/queryClient';
import { goalEvaluation } from '@/features/goals/goal-mark/goalEvaluationFixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { MonthlyBudgetPage } from './MonthlyBudgetPage';

const api = vi.hoisted(() => ({
  listGoalEvaluations: vi.fn(),
  listGoals: vi.fn(),
  closePeriod: vi.fn(),
  countTransactions: vi.fn(),
  readPeriodStatus: vi.fn(),
  createTransaction: vi.fn(),
  createTransfer: vi.fn(),
  recordPortfolioOperation: vi.fn(),
  getSession: vi.fn(),
  getTransaction: vi.fn(),
  listAccounts: vi.fn(),
  listCategories: vi.fn(),
  readInterfacePreferences: vi.fn(),
  readMonthlyBounds: vi.fn(),
  readMonthlyFlows: vi.fn(),
  readMonthlyLedger: vi.fn(),
  readMonthlyLedgerMovements: vi.fn(),
  readMonthlyProjection: vi.fn(),
  readMonthlyRecap: vi.fn(),
  readMonthlyRecapPreferences: vi.fn(),
  saveInterfacePreferences: vi.fn(),
  saveMonthlyRecapPreferences: vi.fn(),
  updateTransaction: vi.fn(),
}));

vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
vi.mock('@/features/goals/goal-panel/GoalPanel', () => ({
  GoalPanel: ({ scope, close }: { scope: { month: string }; close: () => void }) => (
    <div role="dialog" aria-label={`Panneau ${scope.month}`}>
      <button onClick={close} type="button">
        Fermer le panneau
      </button>
    </div>
  ),
}));

const incomeId = '00000000-0000-7000-8000-000000000001';
const expenseId = '00000000-0000-7000-8000-000000000002';
const accountId = '00000000-0000-7000-8000-000000000003';
const emptyAccountId = '00000000-0000-7000-8000-000000000010';
const movementTransactionId = '00000000-0000-7000-8000-000000000005';
const projectionMetric = (value: string | null) => ({
  value,
  assetCode: value === null ? null : 'EUR',
  reason: null,
});
const projection = {
  includesUpcoming: false,
  upcomingCount: 0,
  month: '2026-03',
  periodStart: '2026-03-01',
  periodEnd: '2026-03-31',
  state: 'COMPLETE' as const,
  quality: 'CURRENT' as const,
  pendingCount: 0,
  cashIncome: projectionMetric('3000'),
  nonCashBenefits: projectionMetric('0'),
  benefitSpending: projectionMetric('0'),
  budgetExpenses: projectionMetric('-1000'),
  uncategorizedExpenses: projectionMetric('-25'),
  budgetSurplus: projectionMetric('2000'),
  savingsTransfers: projectionMetric('700'),
  cashSavingsRate: { value: '0.25', assetCode: null, reason: null },
  savingsInflows: projectionMetric('700'),
  savingsWithdrawals: projectionMetric('0'),
  netSavingsTransfers: projectionMetric('700'),
  netSavingsRate: { value: '0.25', assetCode: null, reason: null },
};
const ledger = {
  includesUpcoming: false,
  upcomingCount: 0,
  month: '2026-03',
  periodStart: '2026-03-01',
  periodEnd: '2026-03-31',
  axis: null,
  state: 'COMPLETE' as const,
  quality: 'CURRENT' as const,
  timezone: 'Europe/Paris',
  firstDataMonth: '2025-06',
  pendingCount: 2,
  closed: false,
  actionsAllowed: true,
  actionReason: null,
  incomeCategories: [
    {
      id: incomeId,
      label: 'Salaire',
      icon: 'briefcase',
      color: '#486DF0',
      budgetIncluded: true,
      archived: false,
      total: { value: '0', assetCode: 'EUR', reason: null },
      movementCount: 1,
      hasMovements: true,
      pendingAmount: null,
      pendingCount: 0,
    },
  ],
  expenseCategories: [
    {
      id: expenseId,
      label: 'Voyages',
      icon: 'plane',
      color: '#58B8C0',
      budgetIncluded: false,
      archived: false,
      total: { value: null, assetCode: null, reason: 'NO_MOVEMENTS' as const },
      movementCount: 0,
      hasMovements: false,
      pendingAmount: null,
      pendingCount: 0,
    },
  ],
  accounts: [
    {
      id: accountId,
      label: 'Compte courant',
      assetCode: 'EUR',
      kind: 'CURRENT' as const,
      primaryGroupColor: '#2F9E6E',
      total: { value: '-25.00', assetCode: 'EUR', reason: null },
      movementCount: 2,
      hasMovements: true,
      pendingAmount: null,
      pendingCount: 0,
    },
    {
      id: emptyAccountId,
      label: 'Livret vide',
      assetCode: 'EUR',
      kind: 'SAVINGS' as const,
      primaryGroupColor: null,
      total: { value: null, assetCode: null, reason: 'NO_MOVEMENTS' as const },
      movementCount: 0,
      hasMovements: false,
      pendingAmount: null,
      pendingCount: 0,
    },
  ],
};

const account = {
  id: accountId,
  label: 'Compte courant',
  assetCode: 'EUR',
  status: 'ACTIVE',
  openedOn: '2020-01-01',
};

const recap = {
  month: '2026-03',
  metricPolicy: { version: 1, label: 'All accounts' },
  previousAsOf: '2026-02-28',
  currentAsOf: '2026-03-15',
  provisional: true,
  state: 'PENDING' as const,
  quality: 'CURRENT' as const,
  portfolioCosts: null,
  accounts: [
    {
      accountId,
      label: 'Compte courant',
      institution: 'Banque Exemple',
      kind: 'CURRENT',
      netWorthSign: 1 as const,
      primaryGroupId: 'group-1',
      primaryGroupLabel: 'Liquidités',
      primaryGroupColor: '#FFFFFF',
      eligible: true,
      previousValue: {
        value: '100.00',
        assetCode: 'EUR',
        quality: 'CURRENT' as const,
        ageDays: 0,
        valuedOn: '2026-02-28',
      },
      currentValue: {
        value: null,
        assetCode: null,
        quality: 'MISSING' as const,
        ageDays: null,
        valuedOn: null,
      },
      share: {
        ratio: null,
        percent: null,
        percentDisplay: null,
        reason: 'MISSING_VALUATION' as const,
      },
    },
  ],
  groups: [
    {
      groupId: 'group-1',
      color: '#FFFFFF',
      label: 'Liquidités',
      parentId: null,
      depth: 1,
      value: null,
      previousValue: null,
      share: {
        ratio: null,
        percent: null,
        percentDisplay: null,
        reason: 'MISSING_VALUATION' as const,
      },
      directValue: null,
      directPreviousValue: null,
      directShare: {
        ratio: null,
        percent: null,
        percentDisplay: null,
        reason: 'MISSING_VALUATION' as const,
      },
      hasChildren: false,
    },
  ],
  netWorth: {
    previous: {
      value: '100.00',
      assetCode: 'EUR',
      display: { value: '100.00', assetCode: 'EUR' },
      belowDisplayStep: false,
    },
    previousReason: null,
    current: null,
    currentReason: 'MISSING_VALUATION' as const,
    difference: null,
    differenceReason: 'MISSING_VALUATION' as const,
    changeRatio: null,
    changePercent: null,
    changePercentDisplay: null,
    changeReason: 'MISSING_VALUATION' as const,
    previousQuality: 'CURRENT' as const,
    previousStalestAgeDays: 0,
    previousMissingValuationCount: 0,
    previousStaleValuationCount: 0,
    quality: 'MISSING' as const,
    stalestAgeDays: null,
    eligibleAccountCount: 1,
    missingValuationCount: 1,
    staleValuationCount: 0,
    previousSourceAccountIds: [accountId],
    currentSourceAccountIds: [],
    staleValuations: [],
    previousStaleValuations: [],
  },
  totals: {
    cashIncome: {
      kpi: 'cashIncome' as const,
      value: '1200.00',
      assetCode: 'EUR',
      reason: null,
      pendingCount: 0,
      sourceTransactionIds: [],
      sourceTransferIds: [],
    },
    budgetExpenses: {
      kpi: 'budgetExpenses' as const,
      value: '400.00',
      assetCode: 'EUR',
      reason: null,
      pendingCount: 0,
      sourceTransactionIds: [],
      sourceTransferIds: [],
    },
    savingsInflows: {
      kpi: 'savingsInflows' as const,
      value: '50.00',
      assetCode: 'EUR',
      reason: null,
      pendingCount: 0,
      sourceTransactionIds: [],
      sourceTransferIds: [],
    },
    savingsWithdrawals: {
      kpi: 'savingsWithdrawals' as const,
      value: '0',
      assetCode: 'EUR',
      reason: null,
      pendingCount: 0,
      sourceTransactionIds: [],
      sourceTransferIds: [],
    },
    netSavingsTransfers: {
      kpi: 'netSavingsTransfers' as const,
      value: '-50.00',
      assetCode: 'EUR',
      reason: null,
      pendingCount: 0,
      sourceTransactionIds: [],
      sourceTransferIds: [],
    },
    netSavingsRate: {
      kpi: 'netSavingsRate' as const,
      value: '-0.041666',
      assetCode: null,
      reason: null,
      pendingCount: 0,
      sourceTransactionIds: [],
      sourceTransferIds: [],
    },
    expensesByAxis: [
      {
        axis: 'ESSENTIAL' as const,
        kpi: null,
        value: '400.00',
        assetCode: 'EUR',
        reason: null,
        pendingCount: 0,
        sourceTransactionIds: [],
        sourceTransferIds: [],
      },
    ],
    categories: [
      {
        id: expenseId,
        label: 'Voyages',
        type: 'EXPENSE' as const,
        kpi: null,
        value: '400.00',
        assetCode: 'EUR',
        reason: null,
        pendingCount: 0,
        sourceTransactionIds: [],
        sourceTransferIds: [],
      },
    ],
  },
};

function ok<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

function renderPage(periodKey = '2026-03') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    ...render(
      <QueryClientProvider client={client}>
        <MonthlyBudgetPage periodKey={periodKey} today="2026-03-15" />
      </QueryClientProvider>,
    ),
    queryClient: client,
  };
}

async function loaded() {
  await waitFor(() => expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull());
  await waitFor(() => expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull());
}

describe('MonthlyBudgetPage', () => {
  beforeEach(() => {
    api.listGoals.mockResolvedValue({ data: { items: [] }, response: new Response('{}') });
    api.listGoalEvaluations.mockResolvedValue({
      data: { months: [], years: [] },
      response: new Response('{}'),
    });
    window.history.replaceState({}, '', '/budget/2026/03');
    api.readMonthlyBounds.mockReturnValue(
      ok({ firstDataMonth: '2025-06', currentMonth: '2026-03' }),
    );
    let stored = { includeUpcoming: true, version: 0 };
    api.readInterfacePreferences.mockImplementation(() => ok(stored));
    api.saveInterfacePreferences.mockImplementation(({ body }: { body: typeof stored }) => {
      stored = { ...body, version: body.version + 1 };
      return ok(stored);
    });
    api.readMonthlyLedger.mockReturnValue(ok(ledger));
    api.countTransactions.mockReturnValue(ok({ count: 0 }));
    api.readMonthlyProjection.mockReturnValue(ok(projection));
    api.readMonthlyRecap.mockReturnValue(ok(recap));
    // The flow card has its own spec: here it answers an empty month, which adds no control. It must
    // answer, since a write waits for the invalidated flow before closing its modal.
    api.readMonthlyFlows.mockReturnValue(
      ok({
        month: '2026-03',
        periodStart: '2026-03-01',
        periodEnd: '2026-03-31',
        axis: null,
        state: 'EMPTY',
        quality: 'CURRENT',
        pendingCount: 0,
        includesUpcoming: false,
        upcomingCount: 0,
        total: {
          income: projectionMetric(null),
          expenses: projectionMetric(null),
          balance: projectionMetric(null),
        },
        nodes: [],
        links: [],
        mergedCategories: [],
      }),
    );
    api.readMonthlyRecapPreferences.mockReturnValue(
      ok({ visibleCategoryIds: [expenseId], visibleAxes: ['ESSENTIAL'], version: 0 }),
    );
    api.listCategories.mockReturnValue(ok({ items: [], page: 1, pageSize: 100, total: 0 }));
    api.getSession.mockReturnValue(
      ok({
        authenticated: true,
        provisioned: true,
        user: { id: 'u1', email: 'owner@example.test', displayName: 'Owner' },
        workspace: { id: 'w1', role: 'OWNER', timeZone: 'Europe/Paris' },
      }),
    );
    api.listAccounts.mockReturnValue(ok({ items: [account], page: 1, pageSize: 100, total: 1 }));
    api.readMonthlyLedgerMovements.mockReturnValue(
      ok({
        items: [
          {
            id: '00000000-0000-7000-8000-000000000004',
            transactionId: '00000000-0000-7000-8000-000000000005',
            transferId: null,
            bookedOn: '2026-03-14',
            label: 'Paie mars',
            amount: { value: '2500.00', assetCode: 'EUR' },
            direction: null,
            counterpartAccountId: null,
            counterpartAccountLabel: null,
          },
        ],
        nextCursor: null,
        hasMore: false,
        pageSize: 50,
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
  });

  describe('transactions entry point', () => {
    it.each([
      ['Transactions', '/budget/transactions?period=month&month=2026-03&budgetMonth=2026-03'],
      ['Catégories', '/budget/categories?budgetMonth=2026-03'],
      ['Récurrences', '/budget/recurrences?budgetMonth=2026-03'],
    ])('opens the %s tab through client navigation', async (name, target) => {
      renderPage();
      await loaded();
      const popstate = vi.fn();
      window.addEventListener('popstate', popstate);

      const tabs = screen.getByRole('navigation', { name: 'Budget et transactions' });
      fireEvent.click(within(tabs).getByRole('link', { name }));

      expect(window.location.pathname + window.location.search).toBe(target);
      expect(popstate).toHaveBeenCalled();
      window.removeEventListener('popstate', popstate);
    });

    it.each([
      [1, '1 transaction à catégoriser'],
      [3, '3 transactions à catégoriser'],
    ])(
      'links the %s uncategorized transaction(s) of the month to their queue',
      async (count, label) => {
        api.countTransactions.mockReturnValue(ok({ count }));
        renderPage('2026-02');
        await loaded();

        const link = await screen.findByRole('link', { name: label });
        expect(link.getAttribute('href')).toBe(
          '/budget/transactions?period=month&month=2026-02&categorization=NONE&budgetMonth=2026-02',
        );
        expect(api.countTransactions).toHaveBeenCalledWith(
          expect.objectContaining({
            query: { categorization: 'NONE', from: '2026-02-01', to: '2026-02-28' },
          }),
        );
      },
    );

    it('shows no reminder when nothing is uncategorized', async () => {
      renderPage();
      await loaded();
      await waitFor(() => expect(api.countTransactions).toHaveBeenCalled());

      expect(screen.queryByRole('link', { name: /à catégoriser/ })).toBeNull();
    });

    it('shows no reminder while the count loads or when it fails', async () => {
      api.countTransactions.mockReturnValue(new Promise(() => {}));
      const pending = renderPage();
      await loaded();
      expect(screen.queryByRole('link', { name: /à catégoriser/ })).toBeNull();
      pending.unmount();

      api.countTransactions.mockReturnValue(
        Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
      );
      renderPage();
      await loaded();
      await waitFor(() => expect(api.countTransactions).toHaveBeenCalledTimes(2));
      expect(screen.queryByRole('link', { name: /à catégoriser/ })).toBeNull();
    });

    it('refreshes the reminder count with the other monthly queries', async () => {
      api.readPeriodStatus.mockReturnValue(
        ok({ period: '2026-03', closed: false, ended: true, closure: null, blockers: [] }),
      );
      api.closePeriod.mockReturnValue(
        ok({
          id: 'c1',
          period: '2026-03',
          closedAt: '2026-04-02T08:00:00Z',
          closedBy: 'u1',
          reopenedAt: null,
          reopenReason: null,
          active: true,
          version: 1,
        }),
      );
      const { queryClient } = renderPage();
      await loaded();
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      fireEvent.click(screen.getByRole('button', { name: 'Clôturer ce mois' }));
      const dialog = await screen.findByRole('dialog', { name: 'Clôture du mois' });
      fireEvent.click(await within(dialog).findByRole('button', { name: 'Clôturer le mois' }));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmer la clôture' }));

      await waitFor(() => {
        const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
        expect(keys).toContainEqual(['transactions-count', 'uncategorized', '2026-03']);
      });
    });
  });

  describe('goals panel', () => {
    afterEach(() => window.history.replaceState({}, '', '/'));

    it('opens the panel of the displayed month from the Objectifs button and closes it with Back', async () => {
      renderPage();
      await loaded();
      expect(screen.queryByRole('dialog', { name: 'Panneau 2026-03' })).toBeNull();

      const opener = screen.getByRole('button', { name: 'Objectifs' });
      await waitFor(() => expect(opener.hasAttribute('disabled')).toBe(false));
      fireEvent.click(opener);
      expect(await screen.findByRole('dialog', { name: 'Panneau 2026-03' })).toBeTruthy();
      expect(window.location.search).toBe('?panel=goals');

      await act(async () => {
        window.history.back();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(screen.queryByRole('dialog', { name: 'Panneau 2026-03' })).toBeNull();
    });

    it('shows the goals met out of the goals of the month on the header button', async () => {
      const item = (
        id: string,
        status: 'MET' | 'IN_PROGRESS' | 'NOT_CALCULABLE',
        periodicity: 'MONTHLY' | 'YEARLY' = 'MONTHLY',
      ) => goalEvaluation({ goalId: id, label: id, periodicity, status });
      api.listGoalEvaluations.mockResolvedValue({
        data: {
          months: [
            {
              period: '2026-03',
              items: [item('a', 'MET'), item('b', 'IN_PROGRESS'), item('c', 'NOT_CALCULABLE')],
            },
          ],
          years: [{ period: '2026', items: [item('y', 'MET', 'YEARLY')] }],
        },
        response: new Response('{}'),
      });
      renderPage();
      await loaded();

      const button = await screen.findByRole('button', { name: 'Objectifs : 1 sur 3 atteints' });
      expect(button.title).toBe('Objectifs : 1 sur 3 atteints');
      expect(button.textContent).toContain('1 / 3');
    });

    it('reopens the panel when the page loads on panel=goals', async () => {
      window.history.replaceState({}, '', '/budget/2026/03?panel=goals');
      renderPage();
      expect(await screen.findByRole('dialog', { name: 'Panneau 2026-03' })).toBeTruthy();
    });
  });

  describe('monthly closure button', () => {
    it('offers the closure as an icon button after the goals button, with no overflow menu', async () => {
      renderPage();
      await loaded();

      const header = screen.getByRole('button', { name: 'Objectifs' });
      const trigger = screen.getByRole('button', { name: 'Clôturer ce mois' });
      expect(
        header.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(trigger.textContent).toBe('');
      expect(screen.queryByRole('button', { name: 'Autres actions' })).toBeNull();
    });

    it('keeps the closure reachable when the ledger fails to load', async () => {
      api.readMonthlyLedger.mockReturnValue(
        Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
      );
      renderPage();

      await screen.findByRole('alert');
      const trigger = screen.getByRole('button', { name: 'Clôturer ce mois' }) as HTMLButtonElement;
      expect(trigger.disabled).toBe(false);
    });

    it('keeps the closure reachable when the month bounds fail and the ledger never starts', async () => {
      api.readMonthlyBounds.mockReturnValue(
        Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
      );
      renderPage();

      await screen.findByRole('button', { name: 'Réessayer' });
      expect(api.readMonthlyLedger).not.toHaveBeenCalled();
      const trigger = screen.getByRole('button', { name: 'Clôturer ce mois' }) as HTMLButtonElement;
      expect(trigger.disabled).toBe(false);
    });

    it('keeps the trigger visible and disabled while the ledger loads', () => {
      api.readMonthlyLedger.mockReturnValue(new Promise(() => undefined));
      renderPage();

      const trigger = screen.getByRole('button', { name: 'Clôturer ce mois' }) as HTMLButtonElement;
      expect(trigger.disabled).toBe(true);
    });

    it('opens the closure panel on the displayed month and returns focus to the trigger', async () => {
      api.readPeriodStatus.mockReturnValue(
        ok({ period: '2026-03', closed: false, ended: false, closure: null, blockers: [] }),
      );
      renderPage();
      await loaded();

      const trigger = screen.getByRole('button', { name: 'Clôturer ce mois' });
      fireEvent.click(trigger);

      const dialog = await screen.findByRole('dialog', { name: 'Clôture du mois' });
      expect((within(dialog).getByLabelText('Mois') as HTMLInputElement).value).toBe('2026-03');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Fermer' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    it('refreshes the month queries, without a saved toast, after a successful closing', async () => {
      api.readPeriodStatus.mockReturnValue(
        ok({ period: '2026-03', closed: false, ended: true, closure: null, blockers: [] }),
      );
      api.closePeriod.mockReturnValue(
        ok({
          id: 'c1',
          period: '2026-03',
          closedAt: '2026-04-02T08:00:00Z',
          closedBy: 'u1',
          reopenedAt: null,
          reopenReason: null,
          active: true,
          version: 1,
        }),
      );
      const { queryClient } = renderPage();
      await loaded();
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      fireEvent.click(screen.getByRole('button', { name: 'Clôturer ce mois' }));
      const dialog = await screen.findByRole('dialog', { name: 'Clôture du mois' });
      fireEvent.click(await within(dialog).findByRole('button', { name: 'Clôturer le mois' }));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmer la clôture' }));

      await waitFor(() => {
        const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
        expect(keys).toContainEqual(['monthly-ledger', '2026-03']);
        expect(keys).toContainEqual(['monthly-ledger-movements', '2026-03']);
        expect(keys).toContainEqual(['monthly-recap', '2026-03']);
        expect(keys).toContainEqual(['monthly-bounds']);
      });
      expect(screen.queryByText('Budget enregistré')).toBeNull();
    });
  });

  it('closes the shared transfer modal once a transfer into a portfolio is saved, with no client-side deposit', async () => {
    const destination = {
      ...account,
      kind: 'PORTFOLIO' as const,
      valuationMode: 'PORTFOLIO' as const,
    };
    const source = { ...account, id: 'source', label: 'Banque' };
    api.listAccounts.mockReturnValue(
      ok({ items: [source, destination], page: 1, pageSize: 100, total: 2 }),
    );
    api.createTransfer.mockReturnValue(
      ok({
        target: {
          id: 'incoming',
          accountId: destination.id,
          amount: { value: '1500.00', assetCode: 'EUR' },
          bookedOn: '2026-03-10',
        },
      }),
    );
    renderPage();
    await loaded();
    fireEvent.click(
      screen.getByRole('button', { name: 'Ajouter un virement vers Compte courant' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Nouveau virement' });
    await screen.findByLabelText('Compte source');
    fireEvent.change(within(dialog).getByLabelText('Compte source'), {
      target: { value: source.id },
    });
    fireEvent.change(within(dialog).getByLabelText('Montant (EUR)'), {
      target: { value: '1500.00' },
    });
    fireEvent.change(within(dialog).getByLabelText('Libellé'), {
      target: { value: 'Investissement mensuel' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer le virement' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Nouveau virement' })).toBeNull(),
    );
    expect(api.createTransfer).toHaveBeenCalledOnce();
    expect(api.createTransfer.mock.calls[0]?.[0].headers['Idempotency-Key']).toMatch(
      /^[0-9a-f-]{36}$/,
    );
    expect(api.createTransfer.mock.calls[0]?.[0].headers['X-CSRF-TOKEN']).toBeUndefined();
    expect(api.recordPortfolioOperation).not.toHaveBeenCalled();
  });

  it('reads the stored setting before any read and shows the upcoming notice with its link', async () => {
    api.readInterfacePreferences.mockReturnValue(ok({ includeUpcoming: true, version: 2 }));
    api.readMonthlyLedger.mockReturnValue(
      ok({ ...ledger, includesUpcoming: true, upcomingCount: 2 }),
    );
    renderPage();

    expect(await screen.findByText(/Inclut 2 transactions à venir/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Modifier ce réglage' });
    expect(link.getAttribute('href')).toBe('/parameters/interface');
    expect(api.readMonthlyLedger).toHaveBeenCalledWith(
      expect.objectContaining({ query: { month: '2026-03', includeUpcoming: true } }),
    );
  });

  it('shows the notice in the totals card when the projection counts upcoming rows', async () => {
    api.readMonthlyProjection.mockReturnValue(
      ok({ ...projection, includesUpcoming: true, upcomingCount: 1 }),
    );
    renderPage();

    await screen.findByRole('heading', { name: 'Synthèse des flux' });
    await waitFor(() => {
      const totals = screen.getByRole('heading', { name: 'Synthèse des flux' }).closest('section')!;
      expect(within(totals).getByText(/Inclut 1 transaction à venir/)).toBeTruthy();
    });
  });

  it('passes false with the setting off and shows no notice when none is counted', async () => {
    api.readInterfacePreferences.mockReturnValue(ok({ includeUpcoming: false, version: 3 }));
    renderPage();

    await waitFor(() =>
      expect(api.readMonthlyLedger).toHaveBeenCalledWith(
        expect.objectContaining({ query: { month: '2026-03', includeUpcoming: false } }),
      ),
    );
    await screen.findByText('Paie mars').catch(() => undefined);
    expect(screen.queryByText(/transactions? à venir/)).toBeNull();
  });

  it('asks for the flow of the displayed month once the ledger is read', async () => {
    renderPage();

    await waitFor(() =>
      expect(api.readMonthlyFlows).toHaveBeenCalledWith(
        expect.objectContaining({ query: { month: '2026-03', includeUpcoming: true } }),
      ),
    );
    expect(screen.getByRole('heading', { name: 'Flux du mois' })).toBeTruthy();
  });

  it('keeps its skeleton and reads nothing while the setting loads', async () => {
    api.readInterfacePreferences.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(await screen.findByTestId('monthly-budget-skeleton')).toBeTruthy();
    expect(api.readMonthlyLedger).not.toHaveBeenCalled();
    expect(api.readMonthlyFlows).not.toHaveBeenCalled();
  });

  it('replaces its one named cold-load skeleton and keeps the ledger during a refetch', async () => {
    let resolveLedger: ((value: unknown) => void) | undefined;
    api.readMonthlyLedger.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLedger = resolve;
        }),
    );
    const { queryClient } = renderPage();

    expect(screen.getByTestId('monthly-budget-skeleton')).toBeTruthy();
    const coldPanel = screen.getByRole('region', { name: 'Revenus' });
    expect(within(coldPanel).queryByText(/2026/)).toBeNull();
    expect(within(coldPanel).queryByRole('button', { name: /Expliquer/ })).toBeNull();
    expect(
      within(coldPanel).getByRole('button', { name: 'Ajouter un revenu' }).hasAttribute('disabled'),
    ).toBe(true);
    const skeletonRow = coldPanel.querySelector('ul li')!;
    expect(skeletonRow.querySelectorAll('button')).toHaveLength(1);
    expect(skeletonRow.querySelector('[aria-expanded], [aria-controls]')).toBeNull();
    expect(
      screen
        .getByRole('button', { name: 'Afficher les comptes sans mouvement' })
        .hasAttribute('disabled'),
    ).toBe(true);
    const loadingSettings = screen.getByRole('button', { name: 'Configurer l’affichage' });
    expect(loadingSettings.textContent).toBe('');
    expect(loadingSettings.hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('img', { name: /peuvent encore modifier/ })).toBeNull();
    const loadingExplanation = screen.getByRole('button', {
      name: 'Expliquer : Revenus',
    });
    expect(loadingExplanation.textContent).toBe('Revenus');
    expect(loadingExplanation.hasAttribute('disabled')).toBe(true);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    await waitFor(() => expect(resolveLedger).toBeDefined());
    resolveLedger?.({ data: ledger, response: new Response('{}', { status: 200 }) });
    expect(await screen.findByText('Salaire')).toBeTruthy();
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();

    api.readMonthlyLedger.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['monthly-ledger'] });
    await waitFor(() => expect(api.readMonthlyLedger).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Objectifs' })).toBeTruthy();
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();
  });

  it('replaces the recap skeleton and keeps the recap during a refetch', async () => {
    let resolveRecap: ((value: unknown) => void) | undefined;
    api.readMonthlyRecap.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRecap = resolve;
        }),
    );
    const { queryClient } = renderPage();

    expect(await screen.findByTestId('monthly-recap-skeleton')).toBeTruthy();
    await loaded();
    const incomePanel = screen.getByRole('region', { name: 'Revenus du mois' });
    const pendingTotal = within(incomePanel).getByText('Total des revenus').parentElement!;
    expect(pendingTotal.querySelector('[data-visual-mask] > span > [data-skeleton]')).toBeTruthy();
    const recapSkeleton = screen.getByTestId('monthly-recap-skeleton');
    const totalsPanel = within(recapSkeleton)
      .getByRole('heading', { name: 'Synthèse des flux' })
      .closest('section')!;
    expect(totalsPanel.querySelectorAll('li > div > [data-visual-mask]')).toHaveLength(17);
    for (const amount of totalsPanel.querySelectorAll('li > div > [data-visual-mask]')) {
      expect(amount.querySelector('span > [aria-hidden="true"]')).toBeTruthy();
    }
    const balanceHeaders = within(recapSkeleton).getAllByRole('columnheader').slice(1, 3);
    expect(balanceHeaders.map((header) => header.textContent)).toEqual(['', '']);
    expect(
      balanceHeaders.every((header) => header.querySelector('[aria-hidden="true"]')),
    ).toBeTruthy();

    expect(
      screen.getByTestId('monthly-recap-skeleton').querySelectorAll(':scope > [role="status"]'),
    ).toHaveLength(1);
    resolveRecap?.({ data: recap, response: new Response('{}', { status: 200 }) });
    expect(await screen.findByText('Salaire')).toBeTruthy();
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();

    api.readMonthlyRecap.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['monthly-recap'] });
    await waitFor(() => expect(api.readMonthlyRecap).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Salaire')).toBeTruthy();
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();
  });

  it('replaces the recap skeleton with its error and empty states', async () => {
    api.readMonthlyRecap.mockRejectedValue(new TypeError('offline'));
    const failed = renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Synthèse mensuelle indisponible' }),
    ).toBeTruthy();
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();
    const errorPanel = screen.getByRole('heading', {
      name: 'Synthèse mensuelle indisponible',
    }).parentElement!;
    expect(errorPanel.textContent).toContain('Mars 2026');
    expect(within(errorPanel).getByRole('button', { name: 'Réessayer' })).toBeTruthy();

    failed.unmount();
    api.readMonthlyRecap.mockReturnValue(ok({ ...recap, state: 'EMPTY' }));
    renderPage();
    // The flow card says the same about its own month, so the assertion stays inside the recap.
    await waitFor(() => {
      const recapAside = document.querySelector('aside:not([aria-busy])')!;
      expect(recapAside.textContent).toContain('Aucune donnée comptabilisée pour cette synthèse.');
    });
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();
  });

  it('renders exact zero, hides categories without movement and keeps every account', async () => {
    renderPage();

    expect(await screen.findByRole('button', { name: 'Ajouter un revenu' })).toBeTruthy();
    expect(await screen.findByText('Salaire')).toBeTruthy();
    expect(
      screen.getAllByText((_content, node) => node?.textContent === '-' && node.tagName === 'SPAN')
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('Compte courant')).toBeTruthy();
    expect(screen.queryByText('Livret vide')).toBeNull();
    expect(screen.queryByText('Voyages')).toBeNull();
    expect(screen.queryByText('Hors budget')).toBeNull();
    expect(screen.getByText('2 transactions en attente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher les comptes sans mouvement' }));
    expect(await screen.findByText('Livret vide')).toBeTruthy();
    expect(screen.getByText('Aucun mouvement')).toBeTruthy();
  });

  it('lists an expense category holding only pending movements, greyed and expandable', async () => {
    api.readMonthlyLedger.mockReturnValue(
      ok({
        ...ledger,
        expenseCategories: [
          {
            ...ledger.expenseCategories[0]!,
            total: { value: '0.00', assetCode: 'EUR', reason: null },
            movementCount: 0,
            hasMovements: false,
            pendingAmount: { value: '-25.00', assetCode: 'EUR' },
            pendingCount: 1,
          },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByText('Voyages')).toBeTruthy();
    expect(screen.queryByText('(en attente)')).toBeNull();
    expect(screen.getByRole('button', { name: 'Afficher les mouvements de Voyages' })).toBeTruthy();
  });

  it('shows the backend-owned totals in the ledger panel headers', async () => {
    renderPage();
    await loaded();

    const income = await screen.findByRole('region', { name: 'Revenus du mois' });
    const expense = screen.getByRole('region', { name: 'Dépenses du mois' });
    const transfers = screen.getByRole('region', { name: 'Virements du mois' });

    await waitFor(() => {
      expect(within(income).getByText('Total des revenus').parentElement!.textContent).toContain(
        '1 200,00 €',
      );
      expect(within(expense).getByText('Total des dépenses').parentElement!.textContent).toContain(
        '-400,00 €',
      );
      expect(
        within(transfers).getByText('Total net des virements').parentElement!.textContent,
      ).toContain('-50,00 €');
    });
  });

  it('orders transfer accounts by movement and lets the owner hide empty targets', async () => {
    api.listAccounts.mockReturnValue(
      ok({
        items: [account, { ...account, id: emptyAccountId, label: 'Livret vide' }],
        page: 1,
        pageSize: 100,
        total: 2,
      }),
    );
    api.readMonthlyLedger.mockReturnValue(
      ok({ ...ledger, accounts: [...ledger.accounts].reverse() }),
    );
    renderPage();
    await loaded();
    const panel = screen.getByRole('region', { name: 'Virements du mois' });
    expect(within(panel).getByText('Compte courant')).toBeTruthy();
    expect(within(panel).queryByText('Livret vide')).toBeNull();
    const toggle = within(panel).getByRole('button', {
      name: 'Afficher les comptes sans mouvement',
    });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.getAttribute('title')).toBe('Afficher les comptes sans mouvement');
    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    await within(panel).findByText('Livret vide');
    expect(
      within(panel)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual([expect.stringContaining('Compte courant'), expect.stringContaining('Livret vide')]);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.getAttribute('title')).toBe('Masquer les comptes sans mouvement');
    expect(
      within(panel)
        .getByRole('button', { name: 'Ajouter un virement vers Livret vide' })
        .hasAttribute('disabled'),
    ).toBe(false);

    cleanup();
    renderPage();
    await loaded();
    const restored = screen.getByRole('region', { name: 'Virements du mois' });
    expect(within(restored).getByText('Livret vide')).toBeTruthy();
    expect(
      within(restored)
        .getByRole('button', { name: 'Afficher les comptes sans mouvement' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('renders category rows with their coloured icon, without a single-movement count and concise movement dates', async () => {
    renderPage();
    await loaded();
    const row = screen.getByText('Salaire').closest('li')!;
    expect(row.querySelector('[data-icon="briefcase"] path')?.getAttribute('stroke')).toBe(
      '#486DF0',
    );
    expect(screen.queryByText('(1)')).toBeNull();
    expect(row.textContent).not.toContain('(1)');
    expect(screen.getByText('Salaire').getAttribute('title')).toBe('Salaire');
    // The category's own icon in its colour, as in the category picker, instead of a dot.
    expect(row.querySelector('[data-color-dot]')).toBeNull();
    const toggle = within(row).getByRole('button', { name: 'Afficher les mouvements de Salaire' });
    // An account shows the account icon in its group colour, not a dot.
    const accountRow = screen.getByText('Compte courant', { selector: 'span' }).closest('li')!;
    expect(accountRow.querySelector('[data-color-dot]')).toBeNull();
    expect(
      (accountRow.querySelector('[data-account-icon]') as HTMLElement | null)?.style.color,
    ).toMatch(/#2F9E6E|rgb\(47, 158, 110\)/i);
    expect(toggle.textContent).toContain('Salaire');
    expect(toggle.textContent).not.toContain('(1)');
    expect(within(toggle).queryByRole('button')).toBeNull();
    expect(within(row).getByRole('button', { name: 'Ajouter un revenu dans Salaire' })).not.toBe(
      toggle,
    );
    fireEvent.click(toggle);
    const time = await within(row).findByText('14 mars');
    expect(row.querySelector('[data-icon="briefcase"] path')?.getAttribute('stroke')).toBe(
      '#486DF0',
    );
    expect(time.tagName).toBe('TIME');
    expect(time.getAttribute('datetime')).toBe('2026-03-14');
    expect(
      within(row).getByRole('button', { name: /Modifier le mouvement .*14 mars 2026/ }),
    ).toBeTruthy();
  });

  it('offers no information button when the month has nothing pending', async () => {
    api.readMonthlyRecap.mockReturnValue(ok({ ...recap, state: 'COMPLETE', provisional: false }));
    renderPage();
    await loaded();
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    expect(screen.queryByRole('img', { name: /peuvent encore modifier/ })).toBeNull();
  });

  it('explains empty flow sections and exposes explanations through metric label controls', async () => {
    api.readMonthlyRecapPreferences.mockReturnValue(
      ok({ visibleCategoryIds: [], visibleAxes: [], version: 0 }),
    );
    renderPage();
    await loaded();
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    const totals = screen.getByRole('region', { name: 'Synthèse des flux' });
    expect(within(totals).queryByRole('heading', { name: 'Dépenses par axe' })).toBeNull();
    expect(within(totals).queryByRole('heading', { name: 'Dépenses par catégorie' })).toBeNull();
    const settings = within(totals).getByRole('button', { name: 'Configurer l’affichage' });
    expect(settings.textContent).toBe('');
    expect(settings.getAttribute('title')).toBe('Configurer l’affichage');
    const explanation = within(totals).getByRole('button', {
      name: 'Expliquer : Revenus',
    });
    expect(explanation.textContent).toBe('Revenus');
    expect(explanation.querySelector('svg')).toBeNull();
    explanation.focus();
    expect(document.activeElement).toBe(explanation);
    fireEvent.click(explanation);
    const explanationDialog = await screen.findByRole('dialog', { name: 'Expliquer : Revenus' });
    expect(within(explanationDialog).getByText('Détail', { exact: true })).toBeTruthy();
  });

  it('shows separate benefit figures for an explicit policy excluding employee benefits', async () => {
    api.readMonthlyRecap.mockReturnValue(
      ok({ ...recap, metricPolicy: { version: 2, label: 'Sans titres-restaurant' } }),
    );
    api.readMonthlyProjection.mockReturnValue(
      ok({
        ...projection,
        nonCashBenefits: projectionMetric('120.5'),
        benefitSpending: projectionMetric('80'),
      }),
    );
    renderPage();
    await loaded();
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    const totals = screen.getByRole('region', { name: 'Synthèse des flux' });
    for (const label of [
      'Revenus',
      'Avantages non monétaires',
      'Dépenses des avantages',
      'Dépenses',
      'Dépenses non catégorisées',
      'Excédent',
      'Virements vers l’épargne',
      'Taux d’épargne',
      'Entrées vers l’épargne',
      'Sorties de l’épargne',
      'Épargne nette par virements',
      'Taux d’épargne net',
    ]) {
      expect(within(totals).getByRole('button', { name: `Expliquer : ${label}` })).toBeTruthy();
    }
    const row = within(totals)
      .getByRole('button', { name: 'Expliquer : Avantages non monétaires' })
      .closest('li')!;
    expect(row.textContent).toMatch(/120,50/);
  });

  it('shows empty benefit lines under the all-account default policy', async () => {
    renderPage();
    await loaded();
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    const totals = screen.getByRole('region', { name: 'Synthèse des flux' });
    for (const label of ['Avantages non monétaires', 'Dépenses des avantages']) {
      const row = within(totals)
        .getByRole('button', { name: `Expliquer : ${label}` })
        .closest('li')!;
      expect(row.querySelector('[data-visual-mask]')?.textContent).toBe('-');
    }
  });

  it('keeps the flow summary usable when the extra indicators cannot be read', async () => {
    api.readMonthlyProjection.mockReturnValue({
      data: undefined,
      response: { ok: false, status: 500 },
    });
    renderPage();
    await loaded();
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    const totals = screen.getByRole('region', { name: 'Synthèse des flux' });
    const row = within(totals)
      .getByRole('button', { name: 'Expliquer : Avantages non monétaires' })
      .closest('li')!;
    expect(row.textContent).toMatch(/Non calculable/);
    expect(within(totals).getByRole('button', { name: 'Expliquer : Revenus' })).toBeTruthy();
  });

  it('sorts exact expense totals descending with stable ties and unavailable values last', async () => {
    const values = [
      '9007199254740992.000000000000000000000001',
      null,
      '9007199254740992.000000000000000000000002',
      '9007199254740992.000000000000000000000002',
    ];
    api.readMonthlyLedger.mockReturnValue(
      ok({
        ...ledger,
        expenseCategories: values.map((value, index) => ({
          ...ledger.expenseCategories[0],
          id: `expense-${index}`,
          label: `Expense ${index}`,
          hasMovements: true,
          movementCount: 1,
          total: { value, assetCode: 'EUR', reason: value === null ? 'MIXED_ASSETS' : null },
        })),
      }),
    );
    renderPage();
    await loaded();
    const panel = screen.getByRole('region', { name: 'Dépenses du mois' });
    expect(
      within(panel)
        .getAllByRole('listitem')
        .map((row) => row.querySelector('button')?.getAttribute('aria-label')),
    ).toEqual([
      'Afficher les mouvements de Expense 2',
      'Afficher les mouvements de Expense 3',
      'Afficher les mouvements de Expense 0',
      'Afficher les mouvements de Expense 1',
    ]);
  });

  it('gives a row without movement no accordion toggle and mutes its text', async () => {
    renderPage();
    await loaded();

    const transfers = screen.getByRole('region', { name: 'Virements du mois' });
    fireEvent.click(
      within(transfers).getByRole('button', { name: 'Afficher les comptes sans mouvement' }),
    );
    const emptyRow = (await within(transfers).findByText('Livret vide')).closest('li')!;
    expect(
      screen.queryByRole('button', { name: 'Afficher les mouvements de Livret vide' }),
    ).toBeNull();
    expect(emptyRow.querySelector('[aria-controls]')).toBeNull();
    expect(emptyRow.className).toMatch(/rowEmpty/);
    expect(emptyRow.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Ajouter un virement vers Livret vide',
    );

    const filledRow = within(transfers).getByText('Compte courant').closest('li')!;
    expect(
      screen.getByRole('button', { name: 'Afficher les mouvements de Compte courant' }),
    ).toBeTruthy();
    expect(filledRow.className).not.toMatch(/rowEmpty/);
  });

  it('shows the empty state of a panel whose categories all have no movement', async () => {
    api.readMonthlyLedger.mockReturnValue(ok({ ...ledger, incomeCategories: [] }));
    renderPage();
    await loaded();

    const income = await screen.findByRole('region', { name: 'Revenus du mois' });
    expect(within(income).getByText('Aucune ligne active pour ce mois.')).toBeTruthy();
  });

  it('keeps an out-of-budget expense category that has movements', async () => {
    api.readMonthlyLedger.mockReturnValue(
      ok({
        ...ledger,
        expenseCategories: [
          {
            ...ledger.expenseCategories[0]!,
            total: { value: '-10.00', assetCode: 'EUR', reason: null },
            movementCount: 1,
            hasMovements: true,
          },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByText('Voyages')).toBeTruthy();
    expect(screen.getByText('Hors budget')).toBeTruthy();
  });

  it('opens the transaction editor from a movement and refreshes the ledger after saving', async () => {
    const stored = {
      id: movementTransactionId,
      accountId,
      amount: { value: '2500.00', assetCode: 'EUR' },
      originalAmount: null,
      exchangeRate: null,
      nature: 'INCOME',
      state: 'BOOKED',
      source: 'MANUAL',
      sourceRef: null,
      bookedOn: '2026-03-14',
      valueOn: null,
      authorizedOn: null,
      rawLabel: 'Paie mars',
      counterparty: null,
      note: null,
      paymentMethod: null,
      mcc: null,
      maskedCard: null,
      bankReference: null,
      splits: [],
      version: 3,
      createdAt: '2026-03-14T09:00:00+01:00',
      updatedAt: '2026-03-14T09:00:00+01:00',
      voidedAt: null,
      transferId: null,
      refundOriginalId: null,
      refundOriginalLabel: null,
      refundedAmount: null,
      reviewReason: null,
      reconciliationCandidateIds: [],
      reconciledIntoId: null,
    };
    api.getTransaction.mockReturnValue(ok(stored));
    api.updateTransaction.mockImplementation(({ body }) => ok({ ...stored, ...body }));
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Afficher les mouvements de Salaire' }),
    );
    fireEvent.click(
      await screen.findByRole('button', {
        name: /^Modifier le mouvement Paie mars du .*, 2\s500,00\s€$/,
      }),
    );

    const label = await screen.findByRole('textbox', { name: 'Libellé' });
    const dialog = screen.getByRole('dialog', { name: 'Modifier la transaction' });
    expect(api.getTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: movementTransactionId } }),
    );
    const callsBeforeSave = api.readMonthlyLedger.mock.calls.length;
    const recapCallsBeforeSave = api.readMonthlyRecap.mock.calls.length;
    fireEvent.change(label, { target: { value: 'Paie mars corrigée' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.updateTransaction).toHaveBeenCalledOnce());
    expect(api.updateTransaction.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ path: { id: movementTransactionId } }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(api.readMonthlyLedger.mock.calls.length).toBeGreaterThan(callsBeforeSave),
    );
    await waitFor(() =>
      expect(api.readMonthlyLedgerMovements.mock.calls.length).toBeGreaterThan(1),
    );
    await waitFor(() =>
      expect(api.readMonthlyRecap.mock.calls.length).toBeGreaterThan(recapCallsBeforeSave),
    );
    expect(await screen.findByText('Le mouvement a été enregistré.')).toBeTruthy();
  });

  it('offers a retry when the movement cannot be loaded', async () => {
    api.getTransaction.mockReturnValue(
      Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
    );
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Afficher les mouvements de Salaire' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /^Modifier le mouvement Paie mars/ }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Modifier la transaction' });
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Réessayer' })).toBeTruthy();
  });

  it('does not turn a movement into an edit button while the period is closed', async () => {
    api.readMonthlyLedger.mockReturnValue(
      ok({
        ...ledger,
        closed: true,
        actionsAllowed: false,
        actionReason: 'PERIOD_CLOSED' as const,
      }),
    );
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Afficher les mouvements de Salaire' }),
    );

    expect(await screen.findByText('Paie mars')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Modifier le mouvement/ })).toBeNull();
  });

  it('does not fetch row movements before its accessible accordion is opened', async () => {
    renderPage();

    const toggle = await screen.findByRole('button', {
      name: 'Afficher les mouvements de Salaire',
    });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(api.readMonthlyLedgerMovements).not.toHaveBeenCalled();

    fireEvent.click(toggle);

    await waitFor(() => expect(api.readMonthlyLedgerMovements).toHaveBeenCalledOnce());
    expect(api.readMonthlyLedgerMovements).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: incomeId, kind: 'income' },
        query: { includeUpcoming: true, month: '2026-03' },
      }),
    );
    expect(await screen.findByText('Paie mars')).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('continues an expanded row from the server cursor without loading every history', async () => {
    api.readMonthlyLedgerMovements
      .mockReturnValueOnce(
        ok({
          items: [
            {
              id: '00000000-0000-7000-8000-000000000004',
              transactionId: '00000000-0000-7000-8000-000000000005',
              transferId: null,
              bookedOn: '2026-03-14',
              label: 'Paie mars',
              amount: { value: '2500.00', assetCode: 'EUR' },
              direction: null,
              counterpartAccountId: null,
              counterpartAccountLabel: null,
            },
          ],
          nextCursor: 'next-page',
          hasMore: true,
          pageSize: 50,
        }),
      )
      .mockReturnValueOnce(ok({ items: [], nextCursor: null, hasMore: false, pageSize: 50 }));
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Afficher les mouvements de Salaire' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Afficher les mouvements suivants' }),
    );

    await waitFor(() => expect(api.readMonthlyLedgerMovements).toHaveBeenCalledTimes(2));
    expect(api.readMonthlyLedgerMovements.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({
        query: { cursor: 'next-page', includeUpcoming: true, month: '2026-03' },
      }),
    );
  });

  it('preserves the selected axis in month links and ledger reads', async () => {
    window.history.replaceState({}, '', '/budget/2026/03?axis=ESSENTIAL');
    api.readMonthlyLedger.mockReturnValue(ok({ ...ledger, axis: 'ESSENTIAL' as const }));
    renderPage();
    await loaded();

    expect(((await screen.findByLabelText('Axe analytique')) as HTMLSelectElement).value).toBe(
      'ESSENTIAL',
    );
    expect(screen.getByRole('link', { name: 'Février' }).getAttribute('href')).toBe(
      '/budget/2026/02?axis=ESSENTIAL',
    );
    expect(api.readMonthlyLedger).toHaveBeenCalledWith(
      expect.objectContaining({
        query: { axis: 'ESSENTIAL', includeUpcoming: true, month: '2026-03' },
      }),
    );
  });

  it('preselects the primary account in a budget transaction creation', async () => {
    api.listAccounts.mockReturnValue(
      ok({
        items: [{ ...account, isPrimary: true, kind: 'CURRENT' }],
        page: 1,
        pageSize: 100,
        total: 1,
      }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter un revenu dans Salaire' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nouvelle transaction' });
    await waitFor(() =>
      expect(
        (within(dialog).getByRole('combobox', { name: 'Compte' }) as HTMLSelectElement).value,
      ).toBe(accountId),
    );
  });

  it('keeps the real draft frozen while account options load', async () => {
    let resolveAccounts: ((value: Awaited<ReturnType<typeof ok>>) => void) | undefined;
    api.listAccounts.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAccounts = resolve;
        }),
    );
    renderPage();
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: 'Ajouter un revenu dans Salaire' },
        { timeout: 5000 },
      ),
    );
    const skeleton = await screen.findByTestId('budget-creation-skeleton');
    expect(skeleton.querySelector('fieldset[disabled][inert]')).toBeTruthy();
    const frozenForm = skeleton.querySelector('form')!;
    const tags = Array.from(
      frozenForm.querySelectorAll('*:not(option)'),
      (element) => element.tagName,
    );
    expect(within(skeleton).getAllByRole('status')).toHaveLength(1);
    resolveAccounts?.(await ok({ items: [account], page: 1, pageSize: 100, total: 1 }));
    await waitFor(() => expect(screen.queryByTestId('budget-creation-skeleton')).toBeNull());
    const form = screen
      .getByRole('dialog', { name: 'Nouvelle transaction' })
      .querySelector('form')!;
    expect(
      Array.from(form.querySelectorAll('*:not(option)'), (element) => element.tagName),
    ).toEqual(tags);
    expect((screen.getByRole('combobox', { name: 'Catégorie' }) as HTMLInputElement).value).toBe(
      'Salaire',
    );
  });

  it('opens the shared transaction modal with month, nature and category prefilled', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter un revenu dans Salaire' }));

    expect(await screen.findByRole('dialog', { name: 'Nouvelle transaction' })).toBeTruthy();
    expect(((await screen.findByLabelText('Date comptable')) as HTMLInputElement).value).toBe(
      '2026-03-15',
    );
    expect((screen.getByLabelText('Nature') as HTMLSelectElement).value).toBe('INCOME');
    expect((screen.getByRole('combobox', { name: 'Compte' }) as HTMLSelectElement).value).toBe('');
    expect((screen.getByRole('combobox', { name: 'Catégorie' }) as HTMLInputElement).value).toBe(
      'Salaire',
    );
  });

  it('adds a transaction from an empty panel header with no category preselected', async () => {
    api.readMonthlyLedger.mockReturnValue(ok({ ...ledger, expenseCategories: [] }));
    renderPage();
    await loaded();

    const expense = await screen.findByRole('region', { name: 'Dépenses du mois' });
    expect(within(expense).getByText('Aucune ligne active pour ce mois.')).toBeTruthy();
    fireEvent.click(within(expense).getByRole('button', { name: 'Ajouter une dépense' }));

    expect(await screen.findByRole('dialog', { name: 'Nouvelle transaction' })).toBeTruthy();
    expect(((await screen.findByLabelText('Nature')) as HTMLSelectElement).value).toBe('EXPENSE');
    expect((screen.getByRole('combobox', { name: 'Catégorie' }) as HTMLInputElement).value).toBe(
      '',
    );
  });

  it('disables the panel free-add buttons while the period is closed', async () => {
    api.readMonthlyLedger.mockReturnValue(
      ok({
        ...ledger,
        closed: true,
        actionsAllowed: false,
        actionReason: 'PERIOD_CLOSED' as const,
      }),
    );
    renderPage();

    await screen.findByRole('region', { name: 'Revenus du mois' });
    expect(
      screen.getByRole('button', { name: 'Ajouter un revenu' }).getAttribute('disabled'),
    ).not.toBeNull();
  });

  it('opens the shared transfer modal with destination and date prefilled but no source', async () => {
    renderPage();

    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: 'Ajouter un virement vers Compte courant' },
        { timeout: 5000 },
      ),
    );

    expect(await screen.findByRole('dialog', { name: 'Nouveau virement' })).toBeTruthy();
    expect(((await screen.findByLabelText('Date')) as HTMLInputElement).value).toBe('2026-03-15');
    expect((screen.getByLabelText('Compte source') as HTMLSelectElement).value).toBe('');
    expect((screen.getByLabelText('Compte source') as HTMLSelectElement).disabled).toBe(false);
    expect((screen.getByLabelText('Compte de destination') as HTMLSelectElement).disabled).toBe(
      false,
    );
    expect((screen.getByLabelText('Compte de destination') as HTMLSelectElement).value).toBe(
      accountId,
    );
  });

  it('keeps closed-period creation disabled with a readable reason', async () => {
    api.readMonthlyLedger.mockReturnValue(
      ok({
        ...ledger,
        closed: true,
        actionsAllowed: false,
        actionReason: 'PERIOD_CLOSED' as const,
      }),
    );
    renderPage();

    const add = await screen.findByRole('button', { name: 'Ajouter un revenu dans Salaire' });
    expect(add.getAttribute('disabled')).not.toBeNull();
    expect(add.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getAllByText('Cette période est clôturée.').length).toBeGreaterThan(0);
  });

  it('keeps the year selector and month tabs when the ledger fails to load', async () => {
    api.readMonthlyLedger.mockReturnValue(
      Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
    );
    renderPage();

    expect((await screen.findByRole('alert')).textContent).toContain('Réessayer');
    expect(screen.getByLabelText('Année')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Février' })).toBeTruthy();
  });

  it('keeps the month tabs while the ledger is loading', async () => {
    api.readMonthlyLedger.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByLabelText('Année')).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Février' })).toBeTruthy();
  });

  it('composes the transfer sentence from direction and counterpart account', async () => {
    api.readMonthlyLedgerMovements.mockReturnValue(
      ok({
        items: [
          {
            id: '00000000-0000-7000-8000-000000000006',
            transactionId: '00000000-0000-7000-8000-000000000007',
            transferId: '00000000-0000-7000-8000-000000000008',
            bookedOn: '2026-03-14',
            label: 'Livret A',
            amount: { value: '-300.00', assetCode: 'EUR' },
            direction: 'OUT',
            counterpartAccountId: '00000000-0000-7000-8000-000000000009',
            counterpartAccountLabel: 'Livret A',
          },
        ],
        nextCursor: null,
        hasMore: false,
        pageSize: 50,
      }),
    );
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Afficher les mouvements de Compte courant' }),
    );

    expect(await screen.findByText('Sortie vers Livret A')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Modifier le mouvement/ })).toBeNull();
  });

  it('disables the transfer action for an account that is not active', async () => {
    api.listAccounts.mockReturnValue(
      ok({ items: [{ ...account, status: 'CLOSED' }], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    await waitFor(() => {
      const add = screen.getByRole('button', {
        name: 'Ajouter un virement vers Compte courant',
      });
      expect(add.getAttribute('disabled')).not.toBeNull();
      expect(add.getAttribute('aria-describedby')).toBeTruthy();
    });
    expect(
      screen.getAllByText("Ce compte est clos : aucun virement n'est possible.").length,
    ).toBeGreaterThan(0);
  });

  it('uses the workspace timezone, not the browser one, to decide the current month', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-31T20:00:00Z'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    api.getSession.mockReturnValue(
      ok({ workspace: { id: 'w1', role: 'OWNER', timeZone: 'Pacific/Auckland' } }),
    );
    try {
      render(
        <QueryClientProvider client={client}>
          <MonthlyBudgetPage periodKey="2026-03" />
        </QueryClientProvider>,
      );

      expect(await screen.findByRole('link', { name: 'Avril' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the portfolio costs panel hidden until portfolio taxes are implemented', async () => {
    renderPage();
    await loaded();
    expect(screen.queryByRole('heading', { name: 'Coûts de portefeuille' })).toBeNull();
    cleanup();

    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        portfolioCosts: {
          items: [
            {
              accountId,
              label: 'PEA',
              assetCode: 'EUR',
              fees: { value: '8.98', assetCode: 'EUR' },
              taxes: { value: '4.95', assetCode: 'EUR' },
            },
          ],
          totalFees: { value: '8.98', assetCode: 'EUR' },
          totalTaxes: { value: '4.95', assetCode: 'EUR' },
          assetCode: 'EUR',
        },
      }),
    );
    renderPage();
    await loaded();
    expect(screen.queryByRole('heading', { name: 'Coûts de portefeuille' })).toBeNull();
  });

  it('marks a recap that pending operations can change with an orange clock, not an info button', async () => {
    renderPage();

    await waitFor(() => expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    const mark = await screen.findByRole('img', {
      name: 'Des opérations en attente peuvent encore modifier cette synthèse.',
    });
    expect(mark.querySelector('svg')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Informations sur la synthèse' })).toBeNull();
  });

  it('shows provisional non-calculable recap values, links accounts, and saves owner preferences', async () => {
    api.listCategories.mockReturnValue(
      ok({
        items: [{ id: expenseId, label: 'Voyages', type: 'EXPENSE' }],
        page: 1,
        pageSize: 100,
        total: 1,
      }),
    );
    api.saveMonthlyRecapPreferences.mockReturnValue(
      ok({ visibleCategoryIds: [], visibleAxes: ['ESSENTIAL'], version: 1 }),
    );
    renderPage();

    expect(
      await screen.findByRole('img', { name: 'Valeurs provisoires à la date du jour.' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Valeurs provisoires à la date du jour.' }),
    ).toBeNull();
    // The group's colour moved from a dot to its fold chevron.
    const liquidity = screen.getByRole('button', { name: /^Liquidités/ });
    expect(liquidity.getAttribute('aria-expanded')).toBe('true');
    expect(
      (liquidity.querySelector('[data-expanded]') as HTMLElement | null)?.style.color.toUpperCase(),
    ).toMatch(/#FFFFFF|RGB\(255, 255, 255\)/);
    fireEvent.click(liquidity);
    expect(document.querySelector(`a[href="/accounts/${accountId}"]`)?.closest('tr')?.hidden).toBe(
      true,
    );
    fireEvent.click(liquidity);
    // An account row carries no colour dot: the group colour stays on its chevron.
    expect(
      screen
        .getByRole('link', { name: 'Compte courant' })
        .closest('tr')
        ?.querySelector('[data-color-dot]'),
    ).toBeNull();
    expect(screen.getByRole('link', { name: 'Compte courant' }).getAttribute('href')).toBe(
      `/accounts/${accountId}`,
    );
    expect(screen.getAllByText('Non calculable').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Configurer l’affichage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Affichage de la synthèse' });
    expect(screen.getAllByText('Voyages').length).toBeGreaterThan(0);
    fireEvent.click(await within(dialog).findByLabelText('Voyages'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(api.saveMonthlyRecapPreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { visibleCategoryIds: [], visibleAxes: ['ESSENTIAL'], version: 0 },
        }),
      ),
    );
  });

  it('loads every income and expense category page for recap preferences', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      id: `category-${index + 1}`,
      label: `Category ${index + 1}`,
      type: 'EXPENSE' as const,
    }));
    const incomeCategory = { id: 'category-101', label: 'Income 101', type: 'INCOME' as const };
    api.listCategories.mockImplementation(({ query }) =>
      ok(
        query?.page === 2
          ? { items: [incomeCategory], page: 2, pageSize: 100, total: 101 }
          : { items: firstPage, page: 1, pageSize: 100, total: 101 },
      ),
    );
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        totals: {
          ...recap.totals,
          categories: [
            ...recap.totals.categories,
            { ...recap.totals.categories[0], id: incomeCategory.id },
          ],
        },
      }),
    );
    renderPage();
    await loaded();

    fireEvent.click(await screen.findByRole('button', { name: 'Configurer l’affichage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Affichage de la synthèse' });
    expect(await within(dialog).findByLabelText('Income 101')).toBeTruthy();
    expect(api.listCategories).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ page: 2, pageSize: 100 }) }),
    );
  });

  it('tells spending outside the treasury perimeter apart on a category row, and nothing when null', async () => {
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        totals: {
          ...recap.totals,
          categories: [
            { ...recap.totals.categories[0], benefitSpending: '12.00', benefitAssetCode: 'EUR' },
          ],
        },
      }),
    );
    renderPage();
    await loaded();
    const totals = await screen.findByRole('region', { name: 'Synthèse des flux' });
    const row = (
      await within(totals).findByRole('link', { name: 'Afficher les transactions de Voyages' })
    ).closest('li')!;
    expect(row.textContent).toMatch(/dont avantages :\s*12,00/);
    // The total itself is untouched.
    expect(row.textContent).toMatch(/400,00/);
    cleanup();
    api.readMonthlyRecap.mockReturnValue(ok(recap));
    renderPage();
    await loaded();
    const plain = (
      await within(await screen.findByRole('region', { name: 'Synthèse des flux' })).findByRole(
        'link',
        { name: 'Afficher les transactions de Voyages' },
      )
    ).closest('li')!;
    expect(plain.textContent).not.toMatch(/avantages/);
  });

  it('offers the display settings as tabs, categories then axes', async () => {
    renderPage();
    await loaded();

    fireEvent.click(await screen.findByRole('button', { name: 'Configurer l’affichage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Affichage de la synthèse' });
    const tabs = within(dialog).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Catégories', 'Axes analytiques']);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(tabs[1]!);
    const axis = within(dialog).getByRole('tabpanel', { name: 'Axes analytiques' });
    expect(within(axis).getByLabelText('Essentiel')).toBeTruthy();
  });

  it('offers an archived category when it is represented by the recap', async () => {
    const archivedCategory = {
      id: expenseId,
      label: 'Voyages archivés',
      archived: true,
      type: 'EXPENSE' as const,
    };
    api.listCategories.mockReturnValue(
      ok({ items: [archivedCategory], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();
    await loaded();

    fireEvent.click(await screen.findByRole('button', { name: 'Configurer l’affichage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Affichage de la synthèse' });
    expect(await within(dialog).findByLabelText('Voyages archivés')).toBeTruthy();
    expect(api.listCategories).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ includeArchived: true }) }),
    );
  });

  it.each([
    ['25.00', '25', '+25,00', '+25,00 %', 'positive'],
    ['-25.00', '-25', '−25,00', '−25,00 %', 'negative'],
    ['0.00', '0', '-', '0,00 %', 'neutral'],
  ])(
    'presents canonical wealth variation %s with its sign and comparison dates',
    async (value, rate, amount, percent, tone) => {
      api.readMonthlyRecap.mockReturnValue(
        ok({
          ...recap,
          netWorth: {
            ...recap.netWorth,
            difference: { ...recap.netWorth.previous, value, display: { value, assetCode: 'EUR' } },
            differenceReason: null,
            changePercent: rate,
            changePercentDisplay: rate,
            changeReason: null,
          },
        }),
      );
      renderPage();
      await loaded();
      const panel = screen.getByRole('region', { name: 'Évolution du patrimoine' });
      const difference = within(panel).getByText('Variation').nextElementSibling!;
      const change = within(panel).getByText('Évolution').nextElementSibling!;
      expect(difference.textContent).toContain(amount);
      expect(change.textContent).toBe(percent);
      expect(difference.className).toContain(tone);
      expect(change.className).toContain(tone);
      expect(panel.textContent).toContain('Patrimoine février 2026');
      expect(panel.textContent).toContain('Patrimoine mars 2026');
      expect(
        within(panel)
          .getByRole('img', { name: 'Valeurs provisoires à la date du jour.' })
          .getAttribute('title'),
      ).toBe('Valeurs provisoires à la date du jour.');
      expect(
        within(panel).queryByRole('button', { name: 'Valeurs provisoires à la date du jour.' }),
      ).toBeNull();
    },
  );

  it('keeps null wealth metrics neutral with independent reasons', async () => {
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        netWorth: {
          ...recap.netWorth,
          differenceReason: 'MIXED_ASSETS',
          changeReason: 'ZERO_BASE',
          changePercent: '5',
        },
      }),
    );
    renderPage();
    await loaded();
    const panel = screen.getByRole('region', { name: 'Évolution du patrimoine' });
    const difference = within(panel).getByText('Variation').nextElementSibling!;
    const change = within(panel).getByText('Évolution').nextElementSibling!;
    expect(difference.className).toContain('neutral');
    expect(change.className).toContain('neutral');
    expect(difference.textContent).not.toMatch(/[0-9]/);
    expect(change.textContent).not.toMatch(/[0-9]/);
    expect(difference.querySelector('[title]')?.getAttribute('title')).toContain(
      'plusieurs unités',
    );
    expect(change.querySelector('[title]')?.getAttribute('title')).toContain('nul');
  });

  it('reloads only expense rows when the analytic axis changes', async () => {
    renderPage();
    await loaded();
    expect(screen.getByText('Salaire')).toBeTruthy();

    let resolveNext: ((value: unknown) => void) | undefined;
    api.readMonthlyLedger.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve;
        }),
    );
    fireEvent.change(screen.getByLabelText('Axe analytique'), { target: { value: 'FIXED' } });
    await waitFor(() => expect(api.readMonthlyLedger).toHaveBeenCalledTimes(2));

    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();
    expect(screen.getByText('Salaire')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Virements du mois' })).getByText('Compte courant'),
    ).toBeTruthy();
    const expense = screen.getByRole('region', { name: 'Dépenses du mois' });
    expect(expense.querySelector('[data-skeleton]')).toBeTruthy();
    expect(within(expense).getByRole('combobox')).toBeTruthy();

    resolveNext?.({
      data: { ...ledger, axis: 'FIXED' },
      response: new Response('{}', { status: 200 }),
    });
    await waitFor(() => expect(expense.querySelector('[data-skeleton]')).toBeNull());
    expect(screen.queryByTestId('monthly-budget-skeleton')).toBeNull();
  });

  it('shows the selected axis total in the expense panel header', async () => {
    window.history.replaceState({}, '', '/budget/2026/03?axis=ESSENTIAL');
    renderPage();
    await loaded();
    const panel = screen.getByRole('region', { name: 'Dépenses du mois' });
    const header = panel.querySelector('header')!;
    const actions = header.children[1] as HTMLElement;
    expect(within(panel).getByRole('combobox').getAttribute('aria-label')).toBe('Axe analytique');
    expect(actions.firstElementChild?.querySelector('select')).toBe(
      within(actions).getByRole('combobox'),
    );
    expect(actions.lastElementChild).toBe(
      within(actions).getByRole('button', { name: 'Ajouter une dépense' }),
    );
    expect(within(panel).getByText('Total des dépenses').parentElement?.textContent).toContain(
      '-400,00',
    );
    expect(within(panel).queryByRole('button', { name: /Expliquer/ })).toBeNull();
  });

  it('shows a refund-only expense total as a positive amount', async () => {
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        totals: {
          ...recap.totals,
          budgetExpenses: { ...recap.totals.budgetExpenses, value: '-18.00' },
        },
      }),
    );
    renderPage();
    await loaded();
    const panel = screen.getByRole('region', { name: 'Dépenses du mois' });
    const total = within(panel).getByText('Total des dépenses').parentElement;
    expect(total?.textContent).toContain('18,00');
    expect(total?.textContent).not.toContain('-18,00');
  });

  it('shows a refund-only axis total as a positive amount', async () => {
    window.history.replaceState({}, '', '/budget/2026/03?axis=ESSENTIAL');
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        totals: {
          ...recap.totals,
          expensesByAxis: [{ ...recap.totals.expensesByAxis[0]!, value: '-18.00' }],
        },
      }),
    );
    renderPage();
    await loaded();
    const total = within(screen.getByRole('region', { name: 'Dépenses du mois' })).getByText(
      'Total des dépenses',
    ).parentElement;
    expect(total?.textContent).toContain('18,00');
    expect(total?.textContent).not.toContain('-18,00');
  });

  it('shows one stale valuation marker beside the accounts title', async () => {
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        accounts: [
          {
            ...recap.accounts[0],
            currentValue: {
              value: '250.00',
              assetCode: 'EUR',
              quality: 'STALE' as const,
              ageDays: 5,
              valuedOn: '2026-03-10',
            },
            share: {
              ratio: '0.1234',
              percent: '12.34',
              percentDisplay: '12.34',
              reason: null,
            },
          },
        ],
      }),
    );
    renderPage();
    await loaded();

    const note = 'Valorisation vieille de 5 jours';
    const marker = screen.getByRole('img', { name: note });
    expect(marker.getAttribute('title')).toBe(note);
    expect(marker.closest('td')).toBeNull();
    expect(screen.getAllByRole('img', { name: note })).toHaveLength(1);
    expect(screen.getByText('12,34 %').closest('td')?.className).toContain('share');
  });

  it('reports N−1 valuation staleness even when the current value is current', async () => {
    api.readMonthlyRecap.mockReturnValue(
      ok({
        ...recap,
        netWorth: {
          ...recap.netWorth,
          current: recap.netWorth.previous,
          currentReason: null,
          difference: recap.netWorth.previous,
          differenceReason: null,
          changePercentDisplay: '0',
          changeReason: null,
          previousQuality: 'STALE' as const,
          previousStalestAgeDays: 3,
          previousStaleValuationCount: 1,
          quality: 'CURRENT' as const,
          missingValuationCount: 0,
          staleValuationCount: 0,
        },
      }),
    );
    renderPage();

    expect(await screen.findByText('Au N−1, 1 valorisation est ancienne (3 jours).')).toBeTruthy();
  });

  it('reloads preferences after a stale version refusal', async () => {
    api.saveMonthlyRecapPreferences.mockReturnValue(
      Promise.resolve({ data: undefined, response: new Response('{}', { status: 409 }) }),
    );
    renderPage();
    await loaded();
    fireEvent.click(await screen.findByRole('button', { name: 'Configurer l’affichage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Affichage de la synthèse' });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Enregistrer' }));
    expect(
      await within(dialog).findByRole('button', { name: 'Recharger les préférences' }),
    ).toBeTruthy();
    const readsBeforeReload = api.readMonthlyRecapPreferences.mock.calls.length;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Recharger les préférences' }));
    await waitFor(() =>
      expect(api.readMonthlyRecapPreferences.mock.calls.length).toBeGreaterThan(readsBeforeReload),
    );
  });

  it('sends an axis and a category of the flows summary to the filtered transactions', async () => {
    renderPage();

    await loaded();
    await waitFor(() => expect(screen.queryByTestId('monthly-recap-skeleton')).toBeNull());
    const axis = await screen.findByRole(
      'link',
      { name: 'Afficher les transactions de Essentiel' },
      { timeout: 5000 },
    );
    const axisUrl = new URL(axis.getAttribute('href')!, 'https://cadran.test');
    expect(axisUrl.pathname).toBe('/budget/transactions');
    expect(axisUrl.searchParams.getAll('axis')).toEqual(['ESSENTIAL']);
    expect(axisUrl.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-01$/);

    const category = screen.getByRole('link', { name: 'Afficher les transactions de Voyages' });
    const categoryUrl = new URL(category.getAttribute('href')!, 'https://cadran.test');
    expect(categoryUrl.pathname).toBe('/budget/transactions');
    expect(categoryUrl.searchParams.getAll('categoryId')).toHaveLength(1);
    // A leaf category has no sub-category to include.
    expect(categoryUrl.searchParams.get('includeDescendants')).toBeNull();
  });

  it('retries loading recap preferences and preference categories after errors', async () => {
    api.readMonthlyRecapPreferences.mockReturnValueOnce(
      Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
    );
    renderPage();
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    const preferenceReads = api.readMonthlyRecapPreferences.mock.calls.length;
    fireEvent.click(retry);
    await waitFor(() =>
      expect(api.readMonthlyRecapPreferences.mock.calls.length).toBeGreaterThan(preferenceReads),
    );

    api.listCategories.mockReturnValueOnce(
      Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Configurer l’affichage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Affichage de la synthèse' });
    const categoryReads = api.listCategories.mock.calls.length;
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Réessayer' }));
    await waitFor(() =>
      expect(api.listCategories.mock.calls.length).toBeGreaterThan(categoryReads),
    );
  });

  it('shows a recoverable error for malformed and future month routes without querying', () => {
    const { rerender } = renderPage('not-a-month');

    expect(screen.getByRole('alert').textContent).toContain('Période invalide');
    expect(api.readMonthlyLedger).not.toHaveBeenCalled();

    rerender(
      <QueryClientProvider client={createQueryClient()}>
        <MonthlyBudgetPage periodKey="2026-04" today="2026-03-15" />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('alert').textContent).toContain('Période future');
  });

  describe('history bounds', () => {
    function navigationEvents() {
      const listener = vi.fn();
      window.addEventListener('popstate', listener);
      return { listener, stop: () => window.removeEventListener('popstate', listener) };
    }

    it('replaces a month before the first data month once, keeps the axis and announces it', async () => {
      api.readMonthlyBounds.mockReturnValue(
        ok({ firstDataMonth: '2023-11', currentMonth: '2026-03' }),
      );
      window.history.replaceState({}, '', '/budget/2023/01?axis=FIXED');
      const events = navigationEvents();
      const length = window.history.length;
      renderPage('2023-01');

      await waitFor(() =>
        expect(window.location.pathname + window.location.search).toBe(
          '/budget/2023/11?axis=FIXED',
        ),
      );
      expect(window.history.length).toBe(length);
      expect(events.listener).toHaveBeenCalledTimes(1);
      expect(
        await screen.findByText(/précède l’historique : affichage du mois de novembre 2023/),
      ).toBeTruthy();
      expect(api.readMonthlyLedger).not.toHaveBeenCalled();
      events.stop();
    });

    it('does not redirect a month on or after the first data month, gaps included', async () => {
      api.readMonthlyBounds.mockReturnValue(
        ok({ firstDataMonth: '2023-11', currentMonth: '2026-03' }),
      );
      window.history.replaceState({}, '', '/budget/2024/05');
      const events = navigationEvents();
      renderPage('2024-05');
      await loaded();

      expect(window.location.pathname).toBe('/budget/2024/05');
      expect(events.listener).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'Juin' })).toBeTruthy();
      events.stop();
    });

    it('lists disabled months before the boundary with a reason', async () => {
      api.readMonthlyBounds.mockReturnValue(
        ok({ firstDataMonth: '2023-11', currentMonth: '2026-03' }),
      );
      window.history.replaceState({}, '', '/budget/2023/12');
      renderPage('2023-12');
      await loaded();

      expect(
        screen.getAllByRole('button', { name: /avant le début de l’historique/ }),
      ).toHaveLength(10);
      expect(screen.getByRole('link', { name: 'Novembre' })).toBeTruthy();
      const years = within(screen.getByRole('combobox', { name: 'Année' })).getAllByRole('option');
      expect(years.map((option) => option.textContent)).toEqual(['2026', '2025', '2024', '2023']);
    });

    it('does not redirect an empty workspace and still offers the current month', async () => {
      api.readMonthlyBounds.mockReturnValue(ok({ firstDataMonth: null, currentMonth: '2026-03' }));
      window.history.replaceState({}, '', '/budget/2026/03');
      const events = navigationEvents();
      renderPage('2026-03');
      await loaded();

      expect(events.listener).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'Mars' })).toBeTruthy();
      expect(screen.queryByText(/précède l’historique/)).toBeNull();
      events.stop();
    });

    it('keeps the invalid and future route cards untouched by the bounds', async () => {
      renderPage('not-a-month');
      expect(screen.getByRole('alert').textContent).toContain('Période invalide');
      cleanup();
      renderPage('2026-04');
      expect(screen.getByRole('alert').textContent).toContain('Période future');
      expect(window.location.pathname).toBe('/budget/2026/03');
    });

    it('disables the month controls while the bounds load and never fetches the ledger', async () => {
      api.readMonthlyBounds.mockReturnValue(new Promise(() => undefined));
      renderPage('2026-03');

      const year = await screen.findByRole('combobox', { name: 'Année' });
      expect((year as HTMLSelectElement).disabled).toBe(true);
      expect(screen.queryAllByRole('link', { name: 'Mars' })).toHaveLength(0);
      expect(api.readMonthlyLedger).not.toHaveBeenCalled();
    });

    it('offers a retry without guessing a date or redirecting when the bounds fail', async () => {
      api.readMonthlyBounds.mockReturnValue(
        Promise.resolve({ data: undefined, response: new Response('{}', { status: 500 }) }),
      );
      window.history.replaceState({}, '', '/budget/2023/01');
      renderPage('2023-01');

      fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));
      await waitFor(() => expect(api.readMonthlyBounds).toHaveBeenCalledTimes(2));
      expect(window.location.pathname).toBe('/budget/2023/01');
      expect(api.readMonthlyLedger).not.toHaveBeenCalled();
    });
  });
});
