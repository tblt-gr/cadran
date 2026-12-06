import type { PeriodFlow } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { PeriodFlowCard } from './PeriodFlowCard';
import { countedDays } from './periodFlowText';

const api = vi.hoisted(() => ({ readReportFlows: vi.fn() }));

vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const metric = (value: string) => ({ value, assetCode: 'EUR', reason: null });
const figures = (income: string, expenses: string, balance: string) => ({
  income: metric(income),
  expenses: metric(expenses),
  balance: metric(balance),
});
const node = (
  id: string,
  column: number,
  kind: PeriodFlow['nodes'][number]['kind'],
  label: string,
) => ({
  id,
  columnIndex: column,
  kind,
  label,
  color: null,
  categoryId: null,
});

function flow(mode: PeriodFlow['mode']): PeriodFlow {
  const average = mode === 'MONTHLY_AVERAGE';
  const link = (source: string, target: string, total: string, perMonth: string) => ({
    source,
    target,
    amount: average ? perMonth : total,
    periodAmount: average ? total : null,
  });

  return {
    period: { from: '2026-01', to: '2026-12' },
    mode,
    incompleteMonths: 'exclude',
    axis: null,
    monthCount: average ? 8 : 9,
    excludedMonths: [
      ...(average ? [{ month: '2026-09', state: 'PROVISIONAL' as const }] : []),
      { month: '2026-10', state: 'FUTURE' },
      { month: '2026-11', state: 'FUTURE' },
      { month: '2026-12', state: 'FUTURE' },
    ],
    state: 'COMPLETE',
    quality: 'CURRENT',
    pendingCount: 0,
    total: average ? figures('1000', '400', '600') : figures('8000', '3200', '4800'),
    periodTotal: average ? figures('8000', '3200', '4800') : null,
    nodes: [
      node('i:salary', 0, 'INCOME', 'Salaire'),
      node('total', 1, 'TOTAL', 'Revenus'),
      node('e:home', 2, 'EXPENSE', 'Logement'),
      node('savings', 2, 'SAVINGS', 'Épargne'),
    ],
    links: [
      link('i:salary', 'total', '8000', '1000'),
      link('total', 'e:home', '3200', '400'),
      link('total', 'savings', '4800', '600'),
    ],
    mergedCategories: [],
    savingsTransfersExceed: false,
  };
}

function ok<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

function renderCard(props: Partial<Parameters<typeof PeriodFlowCard>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <PeriodFlowCard
        period={{ from: '2026-01', to: '2026-12' }}
        title="Flux de l’année"
        {...props}
      />
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const list = () => screen.getByRole('list', { name: 'Flux de la période par catégorie' });

beforeEach(() => {
  window.history.replaceState({}, '', '/budget/2026');
  api.readReportFlows.mockImplementation(({ query }: { query: { mode: PeriodFlow['mode'] } }) =>
    ok(flow(query.mode)),
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('PeriodFlowCard', () => {
  it('draws the total by default and names the counted and the other months', async () => {
    renderCard();
    expect(button('Total').getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText(/Total sur 9 mois\./)).toBeTruthy();
    expect(
      screen.getByText(/Non comptés : octobre 2026 à décembre 2026 \(à venir\)\./),
    ).toBeTruthy();
    expect(screen.getByText('Total, de janvier 2026 à décembre 2026')).toBeTruthy();
    expect(api.readReportFlows).toHaveBeenCalledWith(
      expect.objectContaining({
        query: { from: '2026-01', to: '2026-12', mode: 'TOTAL', incompleteMonths: 'exclude' },
      }),
    );
  });

  it('keeps the average in the URL and shows it with the period total in the table', async () => {
    renderCard();
    await screen.findByText(/Total sur 9 mois/);
    fireEvent.click(button('Moyenne mensuelle'));

    expect(window.location.search).toBe('?flow=average');
    expect(await screen.findByText(/Moyenne sur 8 mois\./)).toBeTruthy();
    expect(screen.getByText(/septembre 2026 \(mois en cours\)/)).toBeTruthy();
    // The income source and the block carry 1 000 €, each in its title and in its amount column.
    expect(within(list()).getAllByText(/^1\s000,00\s€$/)).toHaveLength(4);
    fireEvent.click(screen.getByText('Flux', { selector: 'summary *' }));
    const table = await screen.findByRole('table', {
      name: 'Chaque flux de la période, de sa source à sa cible',
    });
    expect(within(table).getByRole('columnheader', { name: 'Moyenne mensuelle' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Total sur la période' })).toBeTruthy();
    expect(within(table).getAllByText(/^8\s000,00\s€$/).length).toBeGreaterThan(0);

    fireEvent.click(button('Total'));
    expect(window.location.search).toBe('');
  });

  it('keeps the unit of the node titles in the URL, apart from the total or average choice', async () => {
    renderCard();
    await screen.findByText(/Total sur 9 mois/);
    fireEvent.click(button('Moyenne mensuelle'));
    fireEvent.click(button('Parts des revenus en pourcentage'));

    expect(window.location.search).toBe('?flow=average&flowUnit=percent');
    expect(within(list()).getAllByText(/^40,00\s%$/).length).toBeGreaterThan(0);
    fireEvent.click(button('Total'));
    expect(window.location.search).toBe('?flowUnit=percent');
    fireEvent.click(button('Montants en euros'));
    expect(window.location.search).toBe('');
  });

  it('says so when the transfers exceed the savings', async () => {
    api.readReportFlows.mockReturnValue(ok({ ...flow('TOTAL'), savingsTransfersExceed: true }));
    renderCard();

    expect(
      await screen.findByText(
        'Les virements de la période dépassent l’épargne : détail non affiché',
      ),
    ).toBeTruthy();
  });

  it('reads the mode of a shared link and keeps the former diagram while the other loads', async () => {
    window.history.replaceState({}, '', '/budget/2026?flow=average');
    renderCard();
    await screen.findByText(/Moyenne sur 8 mois/);
    api.readReportFlows.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(button('Total'));

    expect(screen.getByText(/Moyenne sur 8 mois/)).toBeTruthy();
    expect(list().closest('[aria-busy="true"]')).toBeTruthy();
  });

  it('shows the frame with a disabled toggle while the page loads, without any request', () => {
    renderCard({ enabled: false });

    expect(screen.getByRole('heading', { name: 'Flux de l’année' })).toBeTruthy();
    expect(button('Moyenne mensuelle').matches(':disabled')).toBe(true);
    expect(api.readReportFlows).not.toHaveBeenCalled();
  });

  it('says why a mixed period has no flow, and when a period holds nothing', async () => {
    api.readReportFlows.mockReturnValue(
      ok({
        ...flow('TOTAL'),
        quality: 'MISSING',
        nodes: [],
        links: [],
        total: {
          ...flow('TOTAL').total,
          income: { value: null, assetCode: null, reason: 'MIXED_METRIC_POLICIES' },
        },
      }),
    );
    renderCard();
    expect(await screen.findByText(/plusieurs versions de la politique/)).toBeTruthy();
    cleanup();

    api.readReportFlows.mockReturnValue(ok({ ...flow('TOTAL'), nodes: [], links: [] }));
    renderCard();
    expect(
      await screen.findByText('Aucune donnée comptabilisée pour cette synthèse.'),
    ).toBeTruthy();
  });

  it('offers a retry when the flow cannot be read', async () => {
    api.readReportFlows.mockRejectedValue(new Error('offline'));
    renderCard();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Le flux de la période n’a pas pu être chargé.',
    );
    expect(button('Réessayer')).toBeTruthy();
  });

  it('links to the days of the counted months only', () => {
    expect(countedDays(flow('MONTHLY_AVERAGE'))).toEqual({ from: '2026-01-01', to: '2026-08-31' });
  });
});
