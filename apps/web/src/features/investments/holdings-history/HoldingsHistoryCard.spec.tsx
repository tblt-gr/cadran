import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { holdingsFixture } from '@/features/investments/holdingsFixture';
import { HoldingsHistoryCard } from './HoldingsHistoryCard';
import {
  accountHistoryFixture,
  groupFixture,
  instrumentHistoryFixture,
} from './holdingsHistoryFixture';

const api = vi.hoisted(() => ({ readHoldingsHistory: vi.fn(), listAccountGroups: vi.fn() }));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

function success<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}
function renderCard(view: 'account' | 'asset', holdings = holdingsFixture()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <HoldingsHistoryCard holdings={holdings} view={view} />
    </QueryClientProvider>,
  );
}
/** The legend of the loaded card: the skeleton has one too, so wait until no placeholder is left. */
async function loaded() {
  await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull());
  return screen.getByRole('list', { name: 'Légende des courbes' });
}

describe('HoldingsHistoryCard', () => {
  beforeEach(() => {
    api.readHoldingsHistory.mockImplementation(({ query }) =>
      success(query.by === 'ACCOUNT' ? accountHistoryFixture() : instrumentHistoryFixture()),
    );
    api.listAccountGroups.mockImplementation(() =>
      success({ items: [groupFixture()], page: 1, pageSize: 100, total: 1 }),
    );
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('asks for the last twelve months of the accounts by default', async () => {
    renderCard('account');
    await loaded();

    const query = api.readHoldingsHistory.mock.calls[0]![0].query;
    expect(query.by).toBe('ACCOUNT');
    expect(query.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.getByRole('button', { name: '12 mois' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    await waitFor(() =>
      expect(api.readHoldingsHistory.mock.calls.at(-1)![0].query.from).toBeUndefined(),
    );
  });

  it('lists the legend figures of the holdings read, with the sign of the gain written', async () => {
    renderCard('account');
    const legend = await loaded();

    const rows = within(legend).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const cto = rows[0]!;
    expect(within(cto).getByText('CTO')).toBeTruthy();
    expect(cto.textContent).toMatch(/1\s510,00/);
    // The CTO gain is not calculable in the holdings fixture: a dash with its reason, never zero.
    expect(within(cto).getByText('Plus-value non calculable')).toBeTruthy();
    const pea = rows[1]!;
    expect(pea.textContent).toMatch(/1\s000,00/);
    expect(pea.textContent).toMatch(/\+100,00/);
    expect(pea.querySelector('[class*="gain"]')).toBeTruthy();
  });

  it('draws one line per account and leaves the partial valuation as a gap', async () => {
    renderCard('account');
    await loaded();

    const chart = screen.getByRole('img', {
      name: 'Valeur de chaque compte d’investissement dans le temps',
    });
    expect(chart.querySelectorAll('[data-series]')).toHaveLength(2);
    const cto = chart.querySelector(`[data-series="${accountHistoryFixture().series[0]!.key}"]`)!;
    expect(cto.querySelectorAll('path')).toHaveLength(1);
  });

  it('hides a line when its legend row is pressed and shows it again on a second press', async () => {
    renderCard('account');
    const legend = await loaded();
    const toggle = within(legend).getByRole('button', {
      name: /Afficher ou masquer la courbe : PEA/,
    });

    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelectorAll('svg [data-series]')).toHaveLength(1);
    // The row and its figures stay readable, and the table keeps every column.
    expect(within(legend).getByText('PEA')).toBeTruthy();
    fireEvent.click(toggle);
    expect(document.querySelectorAll('svg [data-series]')).toHaveLength(2);
  });

  it('dims the other lines while a legend row is hovered or focused', async () => {
    renderCard('account');
    const legend = await loaded();
    const [cto, pea] = within(legend).getAllByRole('button');

    fireEvent.focus(pea!);
    expect(document.querySelectorAll('svg [data-dim]')).toHaveLength(1);
    fireEvent.blur(pea!);
    expect(document.querySelectorAll('svg [data-dim]')).toHaveLength(0);
    fireEvent.mouseEnter(cto!);
    expect(document.querySelectorAll('svg [data-dim]')).toHaveLength(1);
  });

  it('draws the accounts in the accent and its lightness steps, whatever colour their group was given', async () => {
    api.listAccountGroups.mockImplementation(() =>
      success({ items: [groupFixture('#803078', 'CUSTOM')], page: 1, pageSize: 100, total: 1 }),
    );
    renderCard('account');
    const legend = await loaded();

    const fills = [...legend.querySelectorAll('circle')].map((circle) =>
      circle.getAttribute('fill'),
    );
    expect(fills[0]).toBe('var(--accent)');
    expect(fills[1]).toBe('color-mix(in srgb, var(--accent) 88%, var(--bg-surface-1))');
    expect(fills.join('')).not.toContain('#');
    const strokes = [...document.querySelectorAll<SVGPathElement>('svg [data-series] path')].map(
      (path) => path.style.stroke,
    );
    expect(strokes.join('')).not.toContain('#');
    expect(api.listAccountGroups).not.toHaveBeenCalled();
  });

  it('holds the same figures in a visually hidden table, newest date first, with a dash for the gap', async () => {
    renderCard('account');
    await loaded();
    expect(screen.queryByText('Voir en tableau')).toBeNull();
    expect(document.querySelector('details')).toBeNull();
    const table = await screen.findByRole('table', {
      name: 'Valeur dans le temps, une colonne par courbe',
    });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['Date', 'CTO', 'PEA']);
    const body = within(table).getAllByRole('row').slice(1);
    expect(body.map((row) => within(row).getAllByRole('rowheader')[0]!.textContent)).toEqual([
      '30/11/2026',
      '31/10/2026',
      '30/09/2026',
    ]);
    expect(body[0]!.textContent).toMatch(/Non calculable/);
    expect(body[1]!.textContent).toMatch(/1\s510,00/);
    expect(table.parentElement!.classList.contains('sr-only')).toBe(true);
    expect(table.closest('[tabindex]')).toBeNull();
  });

  it('draws the instruments and the accounts valued as a total in the asset view', async () => {
    renderCard('asset');
    const legend = await loaded();

    expect(
      screen.getByRole('heading', { name: 'Valeur de chaque actif dans le temps' }),
    ).toBeTruthy();
    const rows = within(legend).getAllByRole('listitem');
    expect(
      rows.map(
        (row) =>
          within(row).getByText(/^(Action A|MSCI World|Comptes valorisés en total)$/).textContent,
      ),
    ).toEqual(['Action A', 'MSCI World', 'Comptes valorisés en total']);
    // The instrument gain and value come from the holdings read.
    expect(rows[1]!.textContent).toMatch(/1\s510,00/);
    expect(rows[1]!.textContent).toMatch(/\+130,00/);
    expect(rows[2]!.textContent).toMatch(/Plus-value non détaillée/);
    const fills = [...legend.querySelectorAll('circle')].map((circle) =>
      circle.getAttribute('fill'),
    );
    expect(fills).toEqual([
      'var(--accent)',
      'color-mix(in srgb, var(--accent) 88%, var(--bg-surface-1))',
      'var(--chart-allocation-2)',
    ]);
    const unsplit = document.querySelector<SVGPathElement>('svg [data-series="UNSPLIT"] path');
    expect(unsplit!.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(api.listAccountGroups).not.toHaveBeenCalled();
  });

  it('keeps the skeleton of the final layout while the history loads', () => {
    api.readHoldingsHistory.mockImplementation(() => new Promise(() => undefined));
    renderCard('account');

    expect(
      screen.getByRole('heading', { name: 'Valeur de chaque compte dans le temps' }),
    ).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Tout' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('Voir en tableau')).toBeNull();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(document.querySelectorAll('[data-skeleton]').length).toBeGreaterThan(0);
    expect(screen.queryByText('Non calculable')).toBeNull();
  });

  it('says there is nothing to plot when no valuation exists in the period', async () => {
    api.readHoldingsHistory.mockImplementation(() =>
      success(accountHistoryFixture({ dates: [], series: [] })),
    );
    renderCard('account');

    expect(await screen.findByText(/Aucune valorisation sur la période/)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('states the mixed assets reason in text instead of drawing lines', async () => {
    api.readHoldingsHistory.mockImplementation(() =>
      success(
        accountHistoryFixture({ assetCode: null, reason: 'MIXED_ASSETS', dates: [], series: [] }),
      ),
    );
    renderCard('account');

    expect(await screen.findByText(/ne partagent pas le même actif/)).toBeTruthy();
  });

  it('reads a series of partial valuations as not calculable, never as zero', async () => {
    const history = accountHistoryFixture();
    api.readHoldingsHistory.mockImplementation(() =>
      success({
        ...history,
        series: history.series.map((series) => ({ ...series, values: [null, null, null] })),
      }),
    );
    renderCard('account');

    expect(await screen.findByText(/Aucune valeur calculable sur la période/)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('announces the truncation to the 240 most recent dates', async () => {
    api.readHoldingsHistory.mockImplementation(() =>
      success(accountHistoryFixture({ truncated: true })),
    );
    renderCard('account');

    expect(
      await screen.findByText('Seules les 240 dates les plus récentes sont tracées.'),
    ).toBeTruthy();
  });

  it('offers a retry when the history cannot be read', async () => {
    api.readHoldingsHistory.mockImplementationOnce(() =>
      Promise.resolve({ error: { code: 'x' }, response: new Response('', { status: 500 }) }),
    );
    renderCard('account');

    expect(await screen.findByText('Impossible de charger l’historique des valeurs')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await loaded();
  });
});
