import type { MonthlyFlow } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { MonthlyFlowCard } from './MonthlyFlowCard';

const api = vi.hoisted(() => ({
  readInterfacePreferences: vi.fn(),
  readMonthlyFlows: vi.fn(),
}));

vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const ID_HOME = '11111111-1111-4111-8111-111111111111';
const ID_RENT = '22222222-2222-4222-8222-222222222222';
const metric = (value: string | null, reason: 'MIXED_ASSETS' | 'NO_MOVEMENTS' | null = null) => ({
  value,
  assetCode: value === null ? null : 'EUR',
  reason,
});
const node = (
  id: string,
  column: number,
  kind: MonthlyFlow['nodes'][number]['kind'],
  label: string,
  categoryId: string | null = null,
) => ({ id, columnIndex: column, kind, label, color: null, categoryId });

const base: Omit<MonthlyFlow, 'total' | 'nodes' | 'links'> = {
  month: '2026-10',
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  axis: null,
  state: 'COMPLETE',
  quality: 'CURRENT',
  pendingCount: 0,
  includesUpcoming: false,
  upcomingCount: 0,
  mergedCategories: [],
  savingsTransfersExceed: false,
};

const flow: MonthlyFlow = {
  ...base,
  total: { income: metric('1000.00'), expenses: metric('400.00'), balance: metric('600.00') },
  nodes: [
    node('i:salary', 0, 'INCOME', 'Salaire'),
    node('total', 1, 'TOTAL', 'Revenus'),
    node('e:home', 2, 'EXPENSE', 'Logement', ID_HOME),
    node('e:rent', 3, 'EXPENSE', 'Loyer', ID_RENT),
    node('savings', 2, 'SAVINGS', 'Épargne'),
  ],
  links: [
    { source: 'i:salary', target: 'total', amount: '1000.00' },
    { source: 'total', target: 'e:home', amount: '400.00' },
    { source: 'e:home', target: 'e:rent', amount: '400.00' },
    { source: 'total', target: 'savings', amount: '600.00' },
  ],
};

function ok<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

/** The list once its values arrived: the skeleton is the same list, drawn with blocks. */
async function loadedList() {
  await waitFor(() => {
    expect(screen.getByRole('list', { name: 'Flux du mois par catégorie' })).toBeTruthy();
    expect(document.querySelector('[data-skeleton]')).toBeNull();
  });

  return screen.getByRole('list', { name: 'Flux du mois par catégorie' });
}

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MonthlyFlowCard axis={null} month="2026-10" />
    </QueryClientProvider>,
  );

  return { ...view, client };
}

function phone(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  api.readInterfacePreferences.mockReturnValue(ok({ includeUpcoming: true, version: 0 }));
  api.readMonthlyFlows.mockReturnValue(ok(flow));
  phone(true);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('MonthlyFlowCard', () => {
  it('keeps its title while loading and asks for the month with the upcoming option', async () => {
    api.readMonthlyFlows.mockReturnValue(new Promise(() => undefined));
    renderCard();
    expect(screen.getByRole('heading', { name: 'Flux du mois' })).toBeTruthy();
    expect(screen.getByText('Flux').closest('summary')?.closest('details')).toBeTruthy();
    await waitFor(() =>
      expect(api.readMonthlyFlows).toHaveBeenCalledWith(
        expect.objectContaining({ query: { month: '2026-10', includeUpcoming: true } }),
      ),
    );
  });

  it('titles the nodes with their share when percent is chosen and keeps it in the URL', async () => {
    window.history.replaceState({}, '', '/budget/monthly');
    renderCard();
    const list = await loadedList();
    expect(within(list).getAllByText(/^400,00\s€$/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Parts des revenus en pourcentage' }));

    expect(window.location.search).toBe('?flowUnit=percent');
    expect(within(list).getAllByText(/^40,00\s%$/).length).toBeGreaterThan(0);
    window.history.replaceState({}, '', '/');
  });

  it('says so when the transfers exceed the savings', async () => {
    api.readMonthlyFlows.mockReturnValue(ok({ ...flow, savingsTransfersExceed: true }));
    renderCard();

    expect(
      await screen.findByText('Les virements du mois dépassent l’épargne : détail non affiché'),
    ).toBeTruthy();
  });

  it('lists the nodes on a phone, stops at three levels and expands by keyboard-reachable buttons', async () => {
    renderCard();
    const list = await loadedList();
    expect(within(list).getByText('Loyer')).toBeTruthy();
    // The income sources lead the list, then one income block; the savings are a first level row.
    expect(within(list).getByText('Salaire')).toBeTruthy();
    expect(within(list).getAllByText('Revenus')).toHaveLength(1);
    expect(within(list).getByText('Épargne').closest('li')?.getAttribute('data-level')).toBe(
      within(list).getByText('Logement').closest('li')?.getAttribute('data-level'),
    );
    const collapse = within(list).getByRole('button', { name: 'Réduire Logement' });
    expect(collapse.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(collapse);
    expect(within(list).queryByText('Loyer')).toBeNull();
    expect(
      within(list)
        .getByRole('button', { name: 'Développer Logement' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('links a category to the month transactions and shows the exact amounts and shares', async () => {
    renderCard();
    const link = await screen.findByRole('link', { name: 'Afficher les transactions de Logement' });
    expect(link.getAttribute('href')).toContain('/budget/transactions');
    expect(link.getAttribute('href')).toContain(ID_HOME);
    expect(screen.getAllByText(/^40,00\s%$/).length).toBeGreaterThan(0);
  });

  it('draws the uncategorized spending as a level 1 node linked to the transactions without a category', async () => {
    api.readMonthlyFlows.mockReturnValue(
      ok({
        ...flow,
        total: { income: metric('1000.00'), expenses: metric('460.24'), balance: metric('539.76') },
        nodes: [
          ...flow.nodes.filter((entry) => entry.kind !== 'SAVINGS'),
          node('e:uncategorized', 2, 'EXPENSE', 'Sans catégorie'),
          node('savings', 2, 'SAVINGS', 'Épargne'),
        ],
        links: [
          ...flow.links.filter((link) => link.target !== 'savings'),
          { source: 'total', target: 'e:uncategorized', amount: '60.24' },
          { source: 'total', target: 'savings', amount: '539.76' },
        ],
      }),
    );
    renderCard();
    const link = await screen.findByRole('link', {
      name: 'Afficher les transactions de Sans catégorie',
    });
    const href = new URL(link.getAttribute('href')!, 'https://x.test');
    expect(href.searchParams.get('categorization')).toBe('NONE');
    expect(href.searchParams.getAll('categoryId')).toEqual([]);
    const list = await loadedList();
    expect(within(list).getByText('Sans catégorie')).toBeTruthy();
    const details = screen.getByText('Flux').closest('details')!;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    const table = await screen.findByRole('table', { name: /Chaque flux du mois/ });
    expect(within(table).getAllByText(/60,24/).length).toBeGreaterThan(0);
    expect(within(table).getAllByText(/539,76/).length).toBeGreaterThan(0);
  });

  it('carries every link in the collapsed table', async () => {
    renderCard();
    await loadedList();
    const details = screen.getByText('Flux').closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByText('Flux'));
    details.open = true;
    fireEvent(details, new Event('toggle'));
    const table = await screen.findByRole('table', { name: /Chaque flux du mois/ });
    expect(within(table).getAllByRole('row')).toHaveLength(flow.links.length + 1);
    expect(within(table).getAllByText(/600,00/).length).toBeGreaterThan(0);
    expect(within(table).getByText('Salaire')).toBeTruthy();
  });

  it('lists the merged categories in the table', async () => {
    api.readMonthlyFlows.mockReturnValue(
      ok({
        ...flow,
        nodes: [...flow.nodes, node('e:others:root', 2, 'EXPENSE', 'Autres')],
        mergedCategories: [
          { nodeId: 'e:others:root', categoryId: ID_RENT, label: 'Timbres', amount: '5.00' },
        ],
      }),
    );
    renderCard();
    await loadedList();
    const details = screen.getByText('Flux').closest('details')!;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(await screen.findByText('Timbres')).toBeTruthy();
  });

  it('says so when nothing was booked and when amounts mix assets', async () => {
    api.readMonthlyFlows.mockReturnValue(
      ok({
        ...flow,
        state: 'EMPTY',
        nodes: [],
        links: [],
        total: {
          income: metric(null, 'NO_MOVEMENTS'),
          expenses: metric(null),
          balance: metric(null),
        },
      }),
    );
    renderCard();
    expect(await screen.findByText(/Aucune donnée comptabilisée/)).toBeTruthy();
    cleanup();
    api.readMonthlyFlows.mockReturnValue(
      ok({
        ...flow,
        quality: 'MISSING',
        nodes: [],
        links: [],
        total: {
          income: metric(null, 'MIXED_ASSETS'),
          expenses: metric(null),
          balance: metric(null),
        },
      }),
    );
    renderCard();
    expect(await screen.findByText(/aucun flux n’est calculé/)).toBeTruthy();
  });

  it('reserves its room without requesting anything while out of the viewport', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const { container } = renderCard();

    expect(screen.getByRole('heading', { name: 'Flux du mois' })).toBeTruthy();
    expect(container.querySelector('[data-skeleton]')).toBeNull();
    expect(api.readMonthlyFlows).not.toHaveBeenCalled();
  });

  it.each([
    ['phone list', true],
    ['chart', false],
  ])('mirrors the loaded frame while loading, as a %s', async (_name, isPhone) => {
    phone(isPhone);
    const frame = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('section > :not(.sr-only)'), (child) => child.tagName);
    api.readMonthlyFlows.mockReturnValue(new Promise(() => undefined));
    const loading = renderCard();
    expect(loading.container.querySelector('[data-skeleton]')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Chargement du flux du mois');
    const skeleton = frame(loading.container);
    cleanup();
    api.readMonthlyFlows.mockReturnValue(ok(flow));
    const loaded = renderCard();
    await screen.findByText('Flux', { selector: 'summary *' });
    await waitFor(() => expect(loaded.container.querySelector('[data-skeleton]')).toBeNull());

    expect(frame(loaded.container)).toEqual(skeleton);
  });

  it('shows no figure of the previous month while the next one loads', async () => {
    const view = renderCard();
    await loadedList();
    api.readMonthlyFlows.mockReturnValue(new Promise(() => undefined));

    view.rerender(
      <QueryClientProvider client={view.client}>
        <MonthlyFlowCard axis="ESSENTIAL" month="2026-09" />
      </QueryClientProvider>,
    );

    expect(screen.queryByText('Loyer')).toBeNull();
    expect(screen.queryByText(/400,00/)).toBeNull();
    expect(view.container.querySelector('[data-skeleton]')).toBeTruthy();
    await waitFor(() =>
      expect(api.readMonthlyFlows).toHaveBeenLastCalledWith(
        expect.objectContaining({
          query: { month: '2026-09', includeUpcoming: true, axis: 'ESSENTIAL' },
        }),
      ),
    );
  });

  it('offers a retry after an error', async () => {
    api.readMonthlyFlows.mockReturnValue(
      Promise.resolve({ error: { status: 500 }, response: new Response('', { status: 500 }) }),
    );
    renderCard();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
  });
});
