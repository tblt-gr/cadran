import type { NetWorth, NetWorthHistory } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { coverageShortfall, defaultPolicy } from '@/features/goals/emergency-fund/fixtures';
import { DashboardPage } from './DashboardPage';

const api = vi.hoisted(() => ({
  readNetWorth: vi.fn(),
  readNetWorthHistory: vi.fn(),
  readMonthlyProjection: vi.fn(),
  readInterfacePreferences: vi.fn(),
  readEmergencyFundCoverage: vi.fn(),
  readEmergencyFundPolicy: vi.fn(),
}));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

/** The narrow no-break space Intl inserts between groups of digits. */
const NARROW = '\u202f';
/** The no-break space Intl inserts before the currency sign. */
const NBSP = '\u00a0';

function amount(value: string) {
  return {
    value,
    assetCode: 'EUR',
    display: { value, assetCode: 'EUR' },
    belowDisplayStep: false,
  };
}

const netWorth: NetWorth = {
  asOf: '2026-09-05',
  total: amount('124680.00'),
  reason: null,
  quality: 'CURRENT',
  stalestAgeDays: 0,
  eligibleAccountCount: 2,
  valuedAccountCount: 2,
  missingValuationCount: 0,
  staleValuationCount: 0,
  delta: {
    comparedOn: '2026-08-05',
    previousTotal: amount('122940.00'),
    previousReason: null,
    amount: amount('1740.00'),
    amountReason: null,
    rate: '0.014153651371808036440540',
    ratePercent: '1.415365137180803644054000',
    ratePercentDisplay: '1.42',
    rateReason: null,
  },
  contributions: [
    {
      accountId: '00000000-0000-7000-8000-0000000000d1',
      label: 'Compte courant',
      kind: 'CURRENT',
      netWorthSign: 1,
      primaryGroupId: '00000000-0000-7000-8000-0000000000b1',
      primaryGroupColor: '#486DF0',
      primaryGroupLabel: 'Liquidités',
      eligible: true,
      amount: amount('60104.00'),
      signedAmount: amount('60104.00'),
      quality: 'CURRENT',
      ageDays: 0,
      valuedOn: '2026-09-05',
      share: {
        ratio: null,
        percent: '48.200000000000000000000000',
        percentDisplay: '48.20',
        reason: null,
      },
    },
  ],
  allocation: [
    {
      color: '#486DF0',
      groupId: '00000000-0000-7000-8000-0000000000b1',
      label: 'Liquidités',
      parentId: null,
      depth: 1,
      value: amount('60104.00'),
      share: {
        ratio: null,
        percent: '4.20080440935498286906',
        percentDisplay: '4.20',
        reason: null,
      },
      directValue: amount('40104.00'),
      directShare: { ratio: null, percent: '2.80', percentDisplay: '2.80', reason: null },
      directPreviousValue: null,
      hasChildren: true,
    },
    {
      color: '#486DF0',
      groupId: '00000000-0000-7000-8000-0000000000b2',
      label: 'Livrets',
      parentId: '00000000-0000-7000-8000-0000000000b1',
      depth: 2,
      value: amount('20000.00'),
      share: {
        ratio: null,
        percent: '16.000000000000000000000000',
        percentDisplay: '16.00',
        reason: null,
      },
      directValue: amount('20000.00'),
      directShare: { ratio: null, percent: '16.00', percentDisplay: '16.00', reason: null },
      directPreviousValue: null,
      hasChildren: false,
    },
  ],
};

function change(value: string, rate: string | null, rateReason: 'NEGATIVE_BASE' | null = null) {
  return { amount: amount(value), amountReason: null, ratePercentDisplay: rate, rateReason };
}

const missingChange = {
  amount: null,
  amountReason: 'MISSING_VALUATION',
  ratePercentDisplay: null,
  rateReason: 'MISSING_VALUATION',
} as const;

const history: NetWorthHistory = {
  asOf: '2026-09-05',
  granularity: 'MONTH',
  delta: netWorth.delta,
  period: 'LAST_12_MONTHS',
  firstDataMonth: '2026-07',
  truncated: false,
  points: [
    {
      on: '2026-07-31',
      total: null,
      reason: 'MISSING_VALUATION',
      quality: 'MISSING',
      change: missingChange,
    },
    {
      on: '2026-08-31',
      total: amount('122940.00'),
      reason: null,
      quality: 'STALE',
      // Not derivable from the figures on screen: the card must print what the server sent.
      change: change('77.00', '9.99'),
    },
    {
      on: '2026-09-05',
      total: amount('124680.00'),
      reason: null,
      quality: 'CURRENT',
      change: change('1740.00', '1.42'),
    },
  ],
};

function success<T>(data: T, status = 200) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status }) });
}

function problem(status: number) {
  const body = { type: 'about:blank', title: 'Refus', status, detail: 'Refus' };

  return Promise.resolve({
    data: undefined,
    error: body,
    response: new Response(JSON.stringify(body), { status }),
  });
}

function metric(value: string | null, assetCode: string | null) {
  return { value, assetCode, reason: value === null ? 'ZERO_BASE' : null, pendingCount: 0 };
}

function monthlyReport() {
  return {
    cashIncome: metric('4320.00', 'EUR'),
    budgetExpenses: metric('2860.00', 'EUR'),
    cashSavingsRate: metric('0.338', null),
  };
}

const defaultPins = [
  { kind: 'KPI', key: 'cashIncome' },
  { kind: 'KPI', key: 'budgetExpenses' },
  { kind: 'KPI', key: 'cashSavingsRate' },
];

function renderDashboard(
  report: object = monthlyReport(),
  preferences: object = {
    includeUpcoming: true,
    dashboardPins: defaultPins,
    showEmergencyFund: true,
    theme: 'dark',
    accent: 'platine',
    language: 'fr',
    version: 0,
  },
) {
  api.readMonthlyProjection.mockImplementation(() => success(report));
  api.readInterfacePreferences.mockImplementation(() => success(preferences));
  api.readEmergencyFundCoverage.mockImplementation(() => success(coverageShortfall));
  api.readEmergencyFundPolicy.mockImplementation(() => success(defaultPolicy));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <DashboardPage apiVersion="v1" />
      </QueryClientProvider>,
    ),
    queryClient,
  };
}

async function loaded() {
  await waitFor(() => expect(screen.queryByTestId('dashboard-skeleton')).toBeNull());
}

describe('DashboardPage', () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    window.history.replaceState({}, '', '/');
    window.localStorage.clear();
  });

  it('places the stale valuation clock beside the net worth title', async () => {
    api.readNetWorth.mockReturnValue(
      success({ ...netWorth, quality: 'STALE', stalestAgeDays: 14 }),
    );
    api.readNetWorthHistory.mockReturnValue(success(history));
    renderDashboard();
    await loaded();

    const title = screen.getByRole('heading', { name: 'Patrimoine net' });
    const clock = screen.getByRole('img', { name: 'Valorisation la plus ancienne : 14 jours' });
    expect(clock.parentElement).toBe(title.parentElement);
    expect(clock.getAttribute('title')).toBe('Valorisation la plus ancienne : 14 jours');
    expect(screen.queryByText('Valorisation la plus ancienne : 14 jours')).toBeNull();
  });

  it('leaves the emergency fund out, without any request, when the setting is off', async () => {
    renderDashboard(monthlyReport(), {
      includeUpcoming: true,
      dashboardPins: defaultPins,
      showEmergencyFund: false,
      version: 1,
    });

    await waitFor(() => expect(screen.queryByTestId('emergency-fund-skeleton')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Fonds d’urgence' })).toBeNull();
    expect(api.readEmergencyFundCoverage).not.toHaveBeenCalled();
  });

  it('shows the emergency fund card after the metric cards, with its policy action', async () => {
    renderDashboard();
    const fund = await screen.findByRole('heading', { name: 'Fonds d’urgence' });
    const saving = await screen.findByRole('heading', { name: /Taux d’épargne/ });
    expect(saving.compareDocumentPosition(fund) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Modifier la politique' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Voir le calcul' })).toBeTruthy();
  });

  it('replaces its one named cold-load skeleton and keeps data during a refetch', async () => {
    let resolveNetWorth:
      ((value: Awaited<ReturnType<typeof success<NetWorth>>>) => void) | undefined;
    api.readNetWorth.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveNetWorth = resolve;
        }),
    );
    api.readNetWorthHistory.mockReturnValue(success(history));

    const { queryClient } = renderDashboard();

    const skeleton = screen.getByTestId('dashboard-skeleton');
    expect(within(skeleton).getAllByRole('status')).toHaveLength(1);
    resolveNetWorth?.(await success(netWorth));
    await loaded();
    expect(screen.getByRole('heading', { name: 'Patrimoine net' })).toBeTruthy();

    api.readNetWorth.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['net-worth'] });
    await waitFor(() => expect(api.readNetWorth).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('heading', { name: 'Patrimoine net' })).toBeTruthy();
    expect(screen.queryByTestId('dashboard-skeleton')).toBeNull();
  });

  it.each([
    ['', '12 mois', 'LAST_12_MONTHS'],
    ['?periode=ytd', 'Depuis janvier', 'YTD'],
    ['?periode=tout', 'Tout', 'ALL'],
    ['?periode=invalid', '12 mois', 'LAST_12_MONTHS'],
  ])('restores %s from the URL', async (query, label, period) => {
    window.history.replaceState({}, '', `/${query}`);
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));
    renderDashboard();
    await loaded();
    expect(screen.getByRole('group', { name: 'Période du graphique' })).toBeTruthy();
    expect(screen.getByRole('button', { name: label, pressed: true })).toBeTruthy();
    expect(api.readNetWorthHistory).toHaveBeenCalledWith(
      expect.objectContaining({ query: { period } }),
    );
  });

  it('keeps the previous series busy until the selected period arrives and updates its table', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValueOnce(success(history));
    let resolveHistory:
      ((value: Awaited<ReturnType<typeof success<NetWorthHistory>>>) => void) | undefined;
    api.readNetWorthHistory.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveHistory = resolve;
        }),
    );
    renderDashboard();
    await loaded();
    await screen.findByRole('img', { name: /Évolution du patrimoine net/ });
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(window.location.search).toBe('?periode=tout');
    const chart = screen.getByRole('figure', { name: 'Évolution du patrimoine' });
    expect(chart.closest('[aria-busy]')?.getAttribute('aria-busy')).toBe('true');
    expect(chart.textContent).toContain('31 juillet 2026');
    expect(screen.getByText('1,42 %').closest('[aria-busy]')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    await waitFor(() => expect(resolveHistory).toBeDefined());
    resolveHistory?.(
      await success({ ...history, period: 'ALL', truncated: true, points: [history.points[2]] }),
    );
    await waitFor(() =>
      expect(chart.closest('[aria-busy]')?.getAttribute('aria-busy')).toBe('false'),
    );
    expect(chart.textContent).not.toContain('31 juillet 2026');
    expect(chart.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(screen.getByText('Seuls les 60 derniers mois sont affichés.')).toBeTruthy();
  });

  it('shows each server comparison for its selected period instead of the standalone monthly delta', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    const comparisons = {
      LAST_12_MONTHS: { value: '400.00', rate: '50.00', on: '2025-09-05' },
      ALL: { value: '600.00', rate: '100.00', on: '2020-03-12' },
      YTD: { value: '200.00', rate: '20.00', on: '2025-12-31' },
    };
    api.readNetWorthHistory.mockImplementation(
      ({ query }: { query: { period: keyof typeof comparisons } }) => {
        const comparison = comparisons[query.period];
        return success({
          ...history,
          delta: {
            ...history.delta,
            comparedOn: comparison.on,
            amount: amount(comparison.value),
            ratePercentDisplay: comparison.rate,
          },
        });
      },
    );
    renderDashboard();
    await loaded();
    const card = screen.getByRole('region', { name: 'Patrimoine net' });
    await waitFor(() => expect(within(card).getByText('50,00 %')).toBeTruthy());
    expect(within(card).getByRole('img', { name: `Hausse de 400,00${NBSP}€` })).toBeTruthy();
    expect(card.textContent).not.toContain('depuis le');
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    await waitFor(() => expect(within(card).getByText('100,00 %')).toBeTruthy());
    expect(within(card).getByRole('img', { name: `Hausse de 600,00${NBSP}€` })).toBeTruthy();
    expect(card.textContent).not.toContain('depuis le');
    fireEvent.click(screen.getByRole('button', { name: 'Depuis janvier' }));
    await waitFor(() => expect(within(card).getByText('20,00 %')).toBeTruthy());
    expect(within(card).getByRole('img', { name: `Hausse de 200,00${NBSP}€` })).toBeTruthy();
    expect(card.textContent).not.toContain('depuis le');
    expect(card.textContent).not.toContain('1,42 %');
  });

  it('keeps the history comparison pending and reports its failure without borrowing the standalone delta', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    let resolveHistory: ((value: Awaited<ReturnType<typeof problem>>) => void) | undefined;
    api.readNetWorthHistory.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveHistory = resolve;
        }),
    );
    renderDashboard();
    await loaded();
    const card = screen.getByRole('region', { name: 'Patrimoine net' });
    expect(card.textContent).not.toContain('1,42 %');
    expect(card.querySelector('[data-skeleton]')).toBeTruthy();
    resolveHistory?.(await problem(500));
    await screen.findByText('Évolution indisponible pour le moment.');
    expect(card.textContent).not.toContain('1,42 %');
  });

  it('preserves unrelated URL state and responds to browser navigation', async () => {
    window.history.replaceState({}, '', '/?other=kept#chart');
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));
    renderDashboard();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Depuis janvier' }));
    expect(window.location.search).toBe('?other=kept&periode=ytd');
    expect(window.location.hash).toBe('#chart');
    window.history.replaceState({}, '', '/?periode=tout');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('button', { name: 'Tout', pressed: true })).toBeTruthy();
  });

  it('allows another selection after a history request fails', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValueOnce(problem(500));
    renderDashboard();
    await loaded();
    await screen.findByText('Historique indisponible pour le moment.');
    api.readNetWorthHistory.mockReturnValue(success(history));
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    await screen.findByRole('figure', { name: 'Évolution du patrimoine' });
  });

  it('renders the selected disabled period buttons in the first-load skeleton', () => {
    window.history.replaceState({}, '', '/?periode=ytd');
    api.readNetWorth.mockImplementation(() => new Promise(() => undefined));
    api.readNetWorthHistory.mockImplementation(() => new Promise(() => undefined));
    renderDashboard();
    const radios = within(screen.getByTestId('dashboard-skeleton')).getAllByRole('button', {
      name: (name) => name !== 'Masquer les montants',
    });
    expect(radios.map((radio) => radio.textContent)).toEqual(['Tout', '12M', 'YTD']);
    expect(radios.every((radio) => (radio as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getByRole('button', { name: 'Depuis janvier', pressed: true })).toBeTruthy();
    const table = within(screen.getByTestId('dashboard-skeleton')).getByRole('table', {
      name: 'Évolution du patrimoine',
    });
    expect(within(table).getByRole('columnheader', { name: 'Date' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Patrimoine net' })).toBeTruthy();
  });

  it('shows the backend total, delta and rate without recomputing them', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const card = await screen.findByRole('heading', { name: 'Patrimoine net' });
    const section = card.closest('section');
    expect(section?.textContent).toContain(`124${NARROW}680,00${NBSP}€`);
    expect(section?.textContent).toContain(`1${NARROW}740,00${NBSP}€`);
    expect(section?.textContent).toContain('1,42 %');
    expect(section?.textContent).not.toContain('Au 5 septembre 2026');
    expect(section?.textContent).not.toContain('1,415365137180803644054 %');
    expect(
      section
        ?.querySelector(`[aria-label="Hausse de 1${NARROW}740,00${NBSP}€"]`)
        ?.getAttribute('data-tone'),
    ).toBe('up');
    expect(
      within(section as HTMLElement)
        .getByText('1,42 %')
        .getAttribute('data-tone'),
    ).toBe('up');
  });

  it('lists only the top-level exclusive groups in the allocation in parent mode', async () => {
    window.localStorage.setItem('cadran.synthese.grouping', 'PARENT');
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const allocation = (await screen.findByRole('heading', { name: 'Allocation' })).closest(
      'section',
    ) as HTMLElement;
    fireEvent.click(within(allocation).getByRole('button', { name: 'Camembert' }));
    expect(allocation.textContent).toContain('Liquidités');
    expect(allocation.textContent).not.toContain('Livrets');
    expect(allocation.textContent).toContain('4,20 %');
    expect(allocation.textContent).not.toContain('4,20080440935498286906');
    const bars = Array.from(allocation.querySelectorAll('svg[width$="%"]'));
    expect(bars.map((bar) => bar.getAttribute('width'))).toEqual(['4.2%']);
  });

  it('defaults to sub-group mode with direct values, then switches and remembers parent mode', async () => {
    window.localStorage.clear();
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const allocation = (await screen.findByRole('heading', { name: 'Allocation' })).closest(
      'section',
    ) as HTMLElement;
    const toggle = within(allocation).getByRole('button', { name: 'Détailler par sous-groupe' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(allocation).getByRole('button', { name: 'Camembert' }));
    expect(allocation.textContent).toContain('Livrets');
    expect(allocation.textContent).toContain('(Liquidités)');
    expect(allocation.textContent).toContain('2,80 %');
    expect(allocation.textContent).toContain('16,00 %');
    expect(allocation.textContent).not.toContain('4,20 %');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(window.localStorage.getItem('cadran.synthese.grouping')).toBe('PARENT');
    expect(allocation.textContent).not.toContain('Livrets');
    expect(allocation.textContent).toContain('4,20 %');
    expect(api.readNetWorth).toHaveBeenCalledTimes(1);
  });

  it('shows the reason in the legend in sub-group mode when nothing is valued', async () => {
    window.localStorage.clear();
    const share = { ratio: null, percent: null, percentDisplay: null, reason: null };
    api.readNetWorth.mockReturnValue(
      success({
        ...netWorth,
        total: null,
        reason: 'MISSING_VALUATION',
        allocation: netWorth.allocation.map((entry) => ({
          ...entry,
          value: null,
          share,
          directValue: null,
          directShare: share,
        })),
      }),
    );
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const allocation = (await screen.findByRole('heading', { name: 'Allocation' })).closest(
      'section',
    ) as HTMLElement;
    fireEvent.click(within(allocation).getByRole('button', { name: 'Camembert' }));
    expect(allocation.textContent).toContain('Livrets');
    expect(allocation.textContent).toContain('Liquidités');
    expect(allocation.querySelectorAll('ul li').length).toBe(2);
    expect(allocation.querySelector('ul')?.textContent).not.toMatch(/\d,\d\d %/);
  });

  it('offers Treemap and Camembert toggles in the allocation section', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const allocation = (await screen.findByRole('heading', { name: 'Allocation' })).closest(
      'section',
    ) as HTMLElement;
    expect(within(allocation).getByRole('button', { name: 'Treemap' })).toBeTruthy();
    expect(within(allocation).getByRole('button', { name: 'Camembert' })).toBeTruthy();
  });

  it('labels the wealth chart axes and previews the hovered point in the card, with no tooltip', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    await screen.findByRole('img', { name: /Évolution du patrimoine net/ });

    const yAxis = screen.getByRole('group', { name: 'Patrimoine net' });
    expect(yAxis.textContent).toContain(`122${NARROW}940,00${NBSP}€`);
    expect(yAxis.textContent).toContain(`124${NARROW}680,00${NBSP}€`);

    const xAxis = screen.getByRole('group', { name: 'Date' });
    expect(xAxis.textContent).toContain('31/07/2026');
    expect(xAxis.textContent).toContain('05/09/2026');

    const card = screen.getByRole('region', { name: 'Patrimoine net' });
    const headline = card.textContent;
    fireEvent.mouseEnter(screen.getByRole('button', { name: /31\/08\/2026/ }));
    expect(screen.queryByRole('tooltip')).toBeNull();
    // The hovered day, its value and the movement since the compared day replace the headline.
    expect(card.textContent).toContain('31 août 2026');
    expect(card.textContent).toContain(`122${NARROW}940,00${NBSP}€`);
    expect(
      within(card).getByRole('img', { name: `Hausse de 77,00${NBSP}€` }).textContent,
    ).toContain(`77,00${NBSP}€`);
    expect(card.textContent).toMatch(/9,99\s%/);
    fireEvent.mouseLeave(screen.getByRole('button', { name: /31\/08\/2026/ }).parentElement!);
    expect(card.textContent).toBe(headline);
  });

  it.each([
    [change('50.00', null, 'NEGATIVE_BASE'), 'Taux non calculable sur une base négative'],
    [
      {
        amount: null,
        amountReason: 'MIXED_ASSETS',
        ratePercentDisplay: null,
        rateReason: 'MIXED_ASSETS',
      } as const,
      'Les comptes inclus sont libellés dans plusieurs unités',
    ],
  ])('states the server reason of a hovered point', async (hovered, reason) => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(
      success({
        ...history,
        points: [history.points[0]!, { ...history.points[1]!, change: hovered }],
      } satisfies NetWorthHistory),
    );

    renderDashboard();
    await loaded();
    await screen.findByRole('img', { name: /Évolution du patrimoine net/ });
    fireEvent.mouseEnter(screen.getByRole('button', { name: /31\/08\/2026/ }));

    const card = screen.getByRole('region', { name: 'Patrimoine net' });
    expect(within(card).getAllByText(reason, { exact: false }).length).toBeGreaterThan(0);
  });

  it('offers a tabular alternative that names an uncomputable month instead of showing zero', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    expect(screen.queryByText('Voir les données sous forme de tableau')).toBeNull();
    const table = screen.getByRole('table', { name: 'Évolution du patrimoine' });
    expect(within(table).getByText('31 juillet 2026')).toBeTruthy();
    expect(within(table).getAllByText('Non calculable').length).toBe(1);
    expect(table.textContent).toContain(`124${NARROW}680,00${NBSP}€`);
  });

  it('marks a lone computable month so it does not read as no data at all', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(
      success({
        ...history,
        points: [
          {
            on: '2026-07-31',
            total: null,
            reason: 'NO_ELIGIBLE_ACCOUNT',
            quality: 'MISSING',
            change: missingChange,
          },
          {
            on: '2026-08-31',
            total: null,
            reason: 'MISSING_VALUATION',
            quality: 'MISSING',
            change: missingChange,
          },
          {
            on: '2026-09-05',
            total: amount('124680.00'),
            reason: null,
            quality: 'CURRENT',
            change: change('1740.00', '1.42'),
          },
        ],
      } satisfies NetWorthHistory),
    );

    renderDashboard();
    await loaded();

    const chart = await screen.findByRole('img', { name: /Évolution du patrimoine net/ });
    expect(chart.querySelectorAll('circle')).toHaveLength(1);
  });

  it('states why a total is missing rather than publishing a zero', async () => {
    api.readNetWorth.mockReturnValue(
      success({
        ...netWorth,
        total: null,
        reason: 'MISSING_VALUATION',
        quality: 'MISSING',
        missingValuationCount: 1,
        delta: { ...netWorth.delta, amount: null, amountReason: 'MISSING_VALUATION' },
      } satisfies NetWorth),
    );
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const section = (await screen.findByRole('heading', { name: 'Patrimoine net' })).closest(
      'section',
    );
    expect(section?.textContent).toContain(
      'Au moins un compte inclus n’a pas de valorisation à cette date',
    );
    expect(section?.textContent).toContain('1 valorisation manquante');
    // The headline states its reason instead of borrowing the shape of a zero.
    expect(within(section as HTMLElement).getAllByText('Non calculable').length).toBeGreaterThan(0);
  });

  it('opens the accounts behind the missing-valuation badge', async () => {
    const missing = { ...netWorth.contributions[0]!, quality: 'MISSING' as const, amount: null };
    api.readNetWorth.mockReturnValue(
      success({
        ...netWorth,
        quality: 'MISSING',
        missingValuationCount: 1,
        contributions: [missing],
      } satisfies NetWorth),
    );
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    fireEvent.click(await screen.findByRole('button', { name: /1 valorisation manquante/ }));

    const dialog = await screen.findByRole('dialog', { name: '1 compte sans valorisation' });
    expect(
      within(dialog).getByRole('link', { name: 'Voir le compte « Compte courant »' }),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the delta and drops the rate on a negative base', async () => {
    api.readNetWorth.mockReturnValue(
      success({
        ...netWorth,
        total: amount('-150000.00'),
      } satisfies NetWorth),
    );
    api.readNetWorthHistory.mockReturnValue(
      success({
        ...history,
        delta: {
          ...netWorth.delta,
          previousTotal: amount('-202050.00'),
          amount: amount('52050.00'),
          rate: null,
          ratePercent: null,
          ratePercentDisplay: null,
          rateReason: 'NEGATIVE_BASE',
        },
      }),
    );

    renderDashboard();
    await loaded();

    const section = (await screen.findByRole('heading', { name: 'Patrimoine net' })).closest(
      'section',
    );
    expect(section?.textContent).toContain(`52${NARROW}050,00${NBSP}€`);
    expect(section?.textContent).toContain('Taux non calculable sur une base négative');
    expect(within(section as HTMLElement).queryByText(/%$/)).toBeNull();
  });

  it('presents a flat month as stable rather than as a rise', async () => {
    api.readNetWorth.mockReturnValue(
      success({
        ...netWorth,
      } satisfies NetWorth),
    );
    api.readNetWorthHistory.mockReturnValue(
      success({
        ...history,
        delta: {
          ...netWorth.delta,
          amount: amount('0.00'),
          rate: '0',
          ratePercent: '0',
          ratePercentDisplay: '0.00',
        },
      }),
    );

    renderDashboard();
    await loaded();

    const section = (await screen.findByRole('heading', { name: 'Patrimoine net' })).closest(
      'section',
    );
    expect(
      section?.querySelector('[aria-label="Patrimoine stable, aucune variation"]'),
    ).toBeTruthy();
    expect(section?.querySelector('[aria-label^="Hausse"]')).toBeNull();
    expect(screen.getByRole('img', { name: 'Patrimoine stable, aucune variation' })).toBeTruthy();
  });

  it('speaks a decrease without a double negative', async () => {
    api.readNetWorth.mockReturnValue(
      success({
        ...netWorth,
      } satisfies NetWorth),
    );
    api.readNetWorthHistory.mockReturnValue(
      success({
        ...history,
        delta: {
          ...netWorth.delta,
          amount: amount('-1740.00'),
          rate: '-0.014153651371808036440540',
          ratePercent: '-1.415365137180803644054000',
          ratePercentDisplay: '-1.42',
        },
      }),
    );

    renderDashboard();
    await loaded();

    const section = (await screen.findByRole('heading', { name: 'Patrimoine net' })).closest(
      'section',
    );
    expect(
      section
        ?.querySelector(`[aria-label="Baisse de 1${NARROW}740,00${NBSP}€"]`)
        ?.getAttribute('data-tone'),
    ).toBe('down');
    expect(
      within(section as HTMLElement)
        .getByText('−1,42 %')
        .getAttribute('data-tone'),
    ).toBe('down');
  });

  it('names an unauthorized caller instead of showing an empty portfolio', async () => {
    api.readNetWorth.mockReturnValue(problem(403));
    api.readNetWorthHistory.mockReturnValue(problem(403));

    renderDashboard();
    await loaded();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Patrimoine inaccessible')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Patrimoine net' })).toBeNull();
  });

  it('offers a retry when the read fails', async () => {
    api.readNetWorth.mockReturnValue(problem(500));
    api.readNetWorthHistory.mockReturnValue(problem(500));

    renderDashboard();
    await loaded();

    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));
    fireEvent.click(retry);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Patrimoine net' })).toBeTruthy();
    });
  });

  it('shows the current month figures from the monthly projection and names the month', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    const income = (await screen.findByRole('heading', { name: 'Revenus' })).closest('section');
    await waitFor(() => expect(income?.textContent).toContain(`4${NARROW}320,00${NBSP}€`));
    const month = new Date().toISOString().slice(0, 7);
    expect(api.readMonthlyProjection).toHaveBeenCalledWith(
      expect.objectContaining({ query: { month, includeUpcoming: true } }),
    );
    expect(income?.textContent).toContain('Mois en cours :');
    const spending = screen.getByRole('heading', { name: 'Dépenses' }).closest('section');
    expect(spending?.textContent).toContain(`2${NARROW}860,00${NBSP}€`);
    const saving = screen.getByRole('heading', { name: 'Taux d’épargne' }).closest('section');
    expect(saving?.textContent).toContain('33,80 %');
  });

  it('marks the current month cards when planned transactions are counted', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard({ ...monthlyReport(), includesUpcoming: true, upcomingCount: 2 });
    await loaded();

    const income = (await screen.findByRole('heading', { name: 'Revenus' })).closest('section');
    await waitFor(() => expect(income?.textContent).toContain('(à venir inclus)'));
  });

  it('passes the stored setting to the monthly read and says nothing when none is counted', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard(
      { ...monthlyReport(), includesUpcoming: false, upcomingCount: 0 },
      { includeUpcoming: false, dashboardPins: defaultPins, version: 3 },
    );
    await loaded();

    const income = (await screen.findByRole('heading', { name: 'Revenus' })).closest('section');
    await waitFor(() => expect(income?.textContent).toContain(`4${NARROW}320,00${NBSP}€`));
    expect(api.readMonthlyProjection).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ includeUpcoming: false }) }),
    );
    expect(income?.textContent).not.toContain('à venir');
  });

  it('keeps a non computable month as a dash-like label, never zero', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard({ ...monthlyReport(), cashSavingsRate: metric(null, null) });
    await loaded();

    const saving = (await screen.findByRole('heading', { name: 'Taux d’épargne' })).closest(
      'section',
    );
    await waitFor(() => expect(saving?.textContent).toContain('Non calculable'));
  });

  it('no longer renders the data quality panel', async () => {
    api.readNetWorth.mockReturnValue(success(netWorth));
    api.readNetWorthHistory.mockReturnValue(success(history));

    renderDashboard();
    await loaded();

    expect(screen.queryByRole('heading', { name: 'Qualité des données' })).toBeNull();
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});
