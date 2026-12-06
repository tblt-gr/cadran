import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import {
  HeaderTitleProvider,
  useHeaderTitleValue,
} from '@/components/layout/header/HeaderTitleContext';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import { goalEvaluation, goalPeriod } from '@/features/goals/goal-mark/goalEvaluationFixtures';
import { multiYearReport } from './multiYearFixtures';
import { BudgetYearPage } from '@/features/budget/year/BudgetYearPage';
import { emptyPeriodFlow } from '@/features/reports/period-flow/periodFlowFixtures';

const api = vi.hoisted(() => ({
  listGoalEvaluations: vi.fn(),
  readAnnualReport: vi.fn(),
  readReportFlows: vi.fn(),
  readMultiYearReport: vi.fn(),
  readMonthlyBounds: vi.fn(),
  readAnnualReportPreferences: vi.fn(),
  saveAnnualReportPreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

function ok<T>(data: T) {
  return { data, response: { ok: true, status: 200 } };
}
function failure(status: number) {
  return { data: undefined, response: { ok: false, status } };
}
async function showChanges() {
  const toggle = screen.getByRole<HTMLButtonElement>('button', { name: /afficher l’évolution/i });
  await waitFor(() => expect(toggle.disabled).toBe(false));
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute('aria-pressed')).toBe('true'));
}

function HeaderTitleProbe({ path }: { path: string }) {
  return <span data-testid="header-title">{useHeaderTitleValue(path)}</span>;
}

function renderPage(search = '?view=multi') {
  window.localStorage.clear();
  window.history.replaceState({}, '', `/budget/2026${search}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    ...render(
      <QueryClientProvider client={client}>
        <HeaderTitleProvider>
          <BudgetYearPage today="2026-09-24" year={2026} />
          <HeaderTitleProbe path="/budget/2026" />
        </HeaderTitleProvider>
      </QueryClientProvider>,
    ),
    queryClient: client,
  };
}

beforeEach(() => {
  api.listGoalEvaluations.mockImplementation(({ query }: { query: { from: string } }) =>
    Promise.resolve(
      ok({ months: [goalPeriod(`${query.from.slice(0, 4)}-08`, goalEvaluation())], years: [] }),
    ),
  );
  api.readMonthlyBounds.mockResolvedValue(
    ok({ firstDataMonth: '2022-01', currentMonth: '2026-09', timezone: 'Europe/Paris' }),
  );
  api.readMultiYearReport.mockResolvedValue(ok(multiYearReport));
  // The annual reports carry the same column set as the multi-year report, as they do for real.
  api.readReportFlows.mockResolvedValue({
    data: emptyPeriodFlow,
    response: { ok: true, status: 200 },
  });
  api.readAnnualReport.mockResolvedValue(
    ok({ ...annualReport, columns: multiYearReport.columns as typeof annualReport.columns }),
  );
  api.readAnnualReportPreferences.mockResolvedValue(
    ok({
      columns: ['cashIncome', 'endNetWorth'],
      goalMarks: true,
      incompleteMonths: 'exclude',
      showChanges: false,
      version: 3,
    }),
  );
  api.saveAnnualReportPreferences.mockImplementation(({ body }: { body: object }) =>
    Promise.resolve(ok({ ...body, version: 4 })),
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MultiYearReportPage', () => {
  it('replaces its one named cold-load skeleton and keeps the report during a refetch', async () => {
    let resolve!: (value: ReturnType<typeof ok<typeof multiYearReport>>) => void;
    api.readMultiYearReport.mockReturnValue(new Promise((r) => (resolve = r)));
    const { queryClient } = renderPage();
    expect(screen.getByTestId('multi-year-report-skeleton')).toBeTruthy();
    expect(
      screen.getByTestId('multi-year-report-skeleton').querySelectorAll('[role="status"]'),
    ).toHaveLength(1);
    expect(document.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(screen.getByTestId('multi-year-report-skeleton').getAttribute('aria-busy')).toBe('true');
    resolve(ok(multiYearReport));
    await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(screen.queryByTestId('multi-year-report-skeleton')).toBeNull();

    api.readMultiYearReport.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['multi-year-report'] });
    await waitFor(() => expect(api.readMultiYearReport).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('table', { name: /rapport détaillé/i })).toBeTruthy();
    expect(screen.queryByTestId('multi-year-report-skeleton')).toBeNull();
  });

  it('publishes the selected year range as the shell header title', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(screen.getByTestId('header-title').textContent).toBe('Rapport pluriannuel 2024-2026');
  });

  it('excludes the running month from both multi-year and detailed annual statistics', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(api.readMultiYearReport).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ incompleteMonths: 'exclude' }) }),
    );
    expect(api.readAnnualReport).toHaveBeenCalledWith(
      expect.objectContaining({ query: { incompleteMonths: 'exclude' } }),
    );
  });

  it('shows exactly one skeleton row per requested year while a narrowed range is fetching', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    let resolveNext!: (value: ReturnType<typeof ok<typeof multiYearReport>>) => void;
    api.readMultiYearReport.mockReturnValue(new Promise((r) => (resolveNext = r)));
    const fromSelect = screen.getByLabelText('Depuis') as HTMLSelectElement;
    fireEvent.change(fromSelect, { target: { value: '2025' } });
    await screen.findByRole('status');
    // Narrowed from 2025 to the previous to (2026): exactly two requested years.
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
    resolveNext(
      ok({ ...multiYearReport, from: 2025, to: 2026, years: multiYearReport.years.slice(1) }),
    );
    await screen.findByRole('table', { name: /rapport détaillé/i });
  });

  it('offers a retry after a non-range error', async () => {
    api.readMultiYearReport.mockResolvedValueOnce(failure(500));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /réessayer/i }));
    expect(await screen.findByRole('table', { name: /rapport détaillé/i })).toBeTruthy();
  });

  it('surfaces a 422 range error as a message, keeping the toolbar selector usable', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    api.readMultiYearReport.mockImplementation(async ({ query }: { query: { from?: number } }) =>
      query.from === 2025 ? failure(422) : ok(multiYearReport),
    );
    const fromSelect = screen.getByLabelText('Depuis') as HTMLSelectElement;
    fireEvent.change(fromSelect, { target: { value: '2025' } });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/15 ans|postérieure/i);
    expect(screen.getByLabelText('Depuis')).toBeTruthy();
    expect(screen.getByLabelText(/jusqu/i)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows the empty state when the workspace has no data', async () => {
    api.readMultiYearReport.mockResolvedValue(ok({ ...multiYearReport, years: [] }));
    renderPage();
    expect(await screen.findByText(/aucune donnée/i)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('renders one folded row per year, oldest first, carrying the figures of the year', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    const toggles = within(table).getAllByRole('button', { name: /^20\d\d$/ });
    expect(toggles.map((toggle) => toggle.textContent)).toEqual(['2024', '2025', '2026']);
    expect(toggles.map((toggle) => toggle.getAttribute('aria-expanded'))).toEqual([
      'false',
      'false',
      'false',
    ]);
    // Folded, the table holds the year rows and no month.
    expect(within(table.querySelector('tbody')!).getAllByRole('row')).toHaveLength(3);
    for (const toggle of toggles) {
      toggle.focus();
      expect(document.activeElement).toBe(toggle);
    }
  });

  it('shows the exact amount and its signed change against the previous year', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(within(table).getAllByText(/24\s?000,00\s?€/).length).toBeGreaterThan(0);
    // The change is hidden until the toolbar toggle asks for it.
    expect(within(table).queryByText(/\+2\s?000,00\s?€/)).toBeNull();
    await showChanges();
    expect((await within(table).findAllByText(/\+2\s?000,00\s?€/)).length).toBeGreaterThan(0);
  });

  it('shows a RATE column change in points, never as a percentage', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    await showChanges();
    expect((await within(table).findAllByText(/\+5,00\s?points/)).length).toBeGreaterThan(0);
  });

  it('shows the changeRatio reason inline when it fails on its own (ZERO_BASE / NEGATIVE_BASE)', async () => {
    api.readMultiYearReport.mockResolvedValue(
      ok({
        ...multiYearReport,
        years: [
          multiYearReport.years[0]!,
          {
            ...multiYearReport.years[1]!,
            cells: {
              ...multiYearReport.years[1]!.cells,
              cashIncome: {
                value: '24000',
                reason: null,
                asOf: null,
                change: '2000',
                changeRatio: null,
                changeReason: 'ZERO_BASE',
              },
            },
          },
          multiYearReport.years[2]!,
        ],
      }),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    await showChanges();
    expect((await within(table).findAllByText(/\+2\s?000,00\s?€/)).length).toBeGreaterThan(0);
    // The ratio failed on its own: a bare dash in its place, its reason only as hidden text.
    expect(within(table).getByText(/valeur nulle l.année précédente/i).className).toContain(
      'sr-only',
    );
    expect(within(table).getAllByLabelText('Évolution en pourcentage').length).toBeGreaterThan(0);
  });

  it('shows no second line under a value that has nothing to compare with', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    const rows = within(table).getAllByRole('row');
    const year2026 = rows.find((row) => row.textContent?.includes('2026'))!;
    expect(within(year2026).queryByTitle(/évolution/i)).toBeNull();
    expect(within(year2026).queryByText(/l.année précédente/i)).toBeNull();
  });

  it('hides the policy column and shows no policy note under the table', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(within(table).queryByRole('columnheader', { name: 'Politique' })).toBeNull();
    expect(within(table).queryByText('v1')).toBeNull();
    expect(screen.queryByText(/Politique d’indicateurs par année/)).toBeNull();
  });

  it('shows no month next to a stock value', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(table.textContent).not.toMatch(
      /\((janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\)/i,
    );
  });

  it('exposes snapshotMonths and liveMonths for a year that mixes both', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    const rows = within(table).getAllByRole('row');
    const year2026 = rows.find((row) => row.textContent?.includes('2026'))!;
    expect(year2026.textContent).toMatch(/8/);
    expect(year2026.textContent).toMatch(/1/);
  });

  it('renders 15 rows for a long history', async () => {
    const years = Array.from({ length: 15 }, (_, index) => ({
      ...multiYearReport.years[0]!,
      year: 2012 + index,
    }));
    api.readMultiYearReport.mockResolvedValue(
      ok({ ...multiYearReport, from: 2012, to: 2026, years }),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(within(table).getAllByRole('button', { name: /^20\d\d$/ })).toHaveLength(15);
  });

  it('opens every year into one chronology of months', async () => {
    api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
      Promise.resolve(
        ok({
          ...annualReport,
          year: path.year,
          rows: annualReport.rows.map((row) => ({
            ...row,
            month: `${path.year}${row.month.slice(4)}`,
          })),
          charts: {
            ...annualReport.charts,
            flows: {
              ...annualReport.charts.flows,
              months: annualReport.charts.flows.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
            netWorth: {
              ...annualReport.charts.netWorth,
              months: annualReport.charts.netWorth.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
          },
        }),
      ),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });

    let table = await screen.findByRole('table', { name: /rapport détaillé 2024-2026/i });
    // Every year starts folded; one button opens them all.
    expect(within(table.querySelector('tbody')!).getAllByRole('row')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Déplier toutes les années' }));
    table = await screen.findByRole('table', { name: /rapport détaillé 2024-2026/i });
    const rows = within(table.querySelector('tbody')!)
      .getAllByRole('row')
      .filter((row) => row.querySelector('button[aria-expanded]') === null);
    expect(rows).toHaveLength(36);
    expect(rows[0]?.textContent).toMatch(/janvier 2024/i);
    expect(
      within(rows[7]!)
        .getByRole('link', { name: /2.000,50/ })
        .getAttribute('href'),
    ).toBe('/budget/2024/08');
    await within(rows[7]!).findByRole('button', { name: /^Objectif :/ });
    // A year folds into its own row: its months leave the table, the other years stay.
    expect(within(table).getByRole('button', { name: '2024' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    fireEvent.click(within(table).getByRole('button', { name: '2024' }));
    expect(within(table).getByRole('button', { name: '2024' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(within(table).queryByText(/janvier 2024/i)).toBeNull();
    expect(within(table).getByText(/janvier 2025/i)).toBeTruthy();
    fireEvent.click(within(table).getByRole('button', { name: '2024' }));
    expect(within(table).getByText(/janvier 2024/i)).toBeTruthy();
    const cards = screen.getByRole('list', { name: /mois de 2024 à 2026/i });
    expect(
      within(cards)
        .getAllByRole('link')
        .some((link) => link.getAttribute('href') === '/budget/2024/08'),
    ).toBe(true);
    expect(within(cards).getAllByRole('button', { name: /^Objectif :/ }).length).toBeGreaterThan(0);
    fireEvent.click(
      within(table).getByRole('button', { name: /expliquer les agrégats : revenus/i }),
    );
    const explanation = screen.getByRole('dialog', { name: 'Revenus' });
    expect(within(explanation).getByText(/de janvier 2024 à décembre 2026/i)).toBeTruthy();
    expect(within(explanation).getByText('Partielle')).toBeTruthy();
    expect(within(explanation).getByText(/^Revenus = somme des entrées/)).toBeTruthy();
    expect(within(explanation).getByText(/Total = somme des valeurs mensuelles/)).toBeTruthy();
    expect(within(explanation).getByText(/^Revenus comptabilisés et non annulés/)).toBeTruthy();
    const terms = Array.from(explanation.querySelectorAll('dt'), (term) => term.textContent);
    expect(terms.slice(0, 4)).toEqual(['Formule', 'Règle d’agrégation', 'Périmètre', 'Qualité']);
    expect(within(explanation).getByText(/2026 : Tous les comptes/)).toBeTruthy();
    const september = within(explanation).getByRole('row', { name: /septembre 2026/i });
    expect(within(september).getByRole('link')).toBeTruthy();
    expect(within(explanation).getByText(/Le total inclut le mois en cours/)).toBeTruthy();
    expect(
      within(explanation)
        .getAllByRole('link')
        .some((link) => link.getAttribute('href') === '/budget/2024/08'),
    ).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(rows[11]?.textContent).toMatch(/décembre 2024/i);
    expect(rows[12]?.textContent).toMatch(/janvier 2025/i);
    expect(rows[35]?.textContent).toMatch(/décembre 2026/i);
    await waitFor(() =>
      expect(screen.getAllByText(/voir les données/i).length).toBeGreaterThanOrEqual(1),
    );
    // One overview for the whole range, not a pair of charts per year.
    const overview = screen.getByRole('region', { name: 'Vue d’ensemble 2024-2026' });
    expect(within(overview).getAllByText(/principales catégories de dépenses/i)).toHaveLength(1);
    expect(screen.queryByRole('region', { name: /^Rapport 20/ })).toBeNull();
    // The two chart tables; the money flow table is hidden, not in a disclosure.
    await waitFor(() => expect(document.querySelectorAll('details table')).toHaveLength(2));
    const alternatives = [...document.querySelectorAll('details table')];
    expect(alternatives.map((table) => table.querySelectorAll('tbody tr').length)).toEqual([
      36, 36,
    ]);
    expect(api.readAnnualReport).toHaveBeenCalledWith(
      expect.objectContaining({ path: { year: 2024 } }),
    );
  });

  it('prefixes the first year opening only, never drawing a December twice', async () => {
    api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
      Promise.resolve(
        ok({
          ...annualReport,
          year: path.year,
          rows: annualReport.rows.map((row) => ({
            ...row,
            month: `${path.year}${row.month.slice(4)}`,
          })),
          charts: {
            ...annualReport.charts,
            flows: {
              ...annualReport.charts.flows,
              months: annualReport.charts.flows.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
            netWorth: {
              ...annualReport.charts.netWorth,
              opening: { month: `${path.year - 1}-12`, value: { value: '1000.00', reason: null } },
              months: annualReport.charts.netWorth.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
          },
        }),
      ),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });

    await screen.findByRole('table', { name: /rapport détaillé 2024-2026/i });
    // The two chart tables; the money flow table is hidden, not in a disclosure.
    await waitFor(() => expect(document.querySelectorAll('details table')).toHaveLength(2));

    const netWorth = [...document.querySelectorAll('details table')][1]!;
    const labels = [...netWorth.querySelectorAll('tbody th')].map((cell) => cell.textContent);
    expect(labels).toHaveLength(37);
    expect(labels[0]).toMatch(/déc.*2023/i);
    expect(labels.filter((label) => /^déc/i.test(label ?? ''))).toHaveLength(4);
  });

  it('keeps cached detailed charts when an annual refetch fails', async () => {
    api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
      Promise.resolve(ok({ ...annualReport, year: path.year })),
    );
    const { queryClient } = renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    await screen.findByRole('table', { name: /rapport détaillé/i });
    api.readAnnualReport.mockResolvedValue(failure(500));
    await queryClient.invalidateQueries({ queryKey: ['annual-report'] });
    const overview = screen.getByRole('region', { name: 'Vue d’ensemble 2024-2026' });
    expect(within(overview).getAllByText('Principales catégories de dépenses')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Rapport 2024' })).toBeNull();
  });

  it('replaces chart skeletons when a detailed annual request fails', async () => {
    api.readAnnualReport.mockResolvedValue(failure(500));
    renderPage();
    await screen.findAllByRole('alert');
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
  });

  it('keeps the view switch present while the detailed annual reports are loading', async () => {
    api.readAnnualReport.mockReturnValue(new Promise(() => undefined));
    renderPage();
    await screen.findByTestId('detailed-reports-skeleton');

    expect(screen.getByRole('group', { name: /type de rapport/i })).toBeTruthy();
    // The money flow card says its own state; the report skeleton is announced once.
    await screen.findByText('Aucune donnée comptabilisée pour cette synthèse.');
    expect(screen.getAllByText(/chargement/i)).toHaveLength(1);
    expect(screen.getByTestId('detailed-reports-skeleton').getAttribute('aria-busy')).toBe('true');
  });

  it('shows one policy warning before the continuous chronology when the selected years differ', async () => {
    api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
      Promise.resolve(
        ok({
          ...annualReport,
          year: path.year,
          rows: annualReport.rows.map((row) => ({
            ...row,
            month: `${path.year}${row.month.slice(4)}`,
          })),
          charts: {
            ...annualReport.charts,
            flows: {
              ...annualReport.charts.flows,
              months: annualReport.charts.flows.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
            netWorth: {
              ...annualReport.charts.netWorth,
              months: annualReport.charts.netWorth.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
          },
        }),
      ),
    );
    api.readMultiYearReport.mockResolvedValue(
      ok({
        ...multiYearReport,
        years: [
          multiYearReport.years[0]!,
          {
            ...multiYearReport.years[1]!,
            metricPolicy: { state: 'SINGLE', version: 2 },
          },
          multiYearReport.years[2]!,
        ],
      }),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });

    expect(
      await screen.findByText(/plusieurs versions de la politique d’indicateurs/i),
    ).toBeTruthy();
    expect(screen.getAllByRole('table', { name: /rapport détaillé/i })).toHaveLength(1);
  });

  it('loads annual months only for the currently selected detailed range', async () => {
    api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
      Promise.resolve(
        ok({
          ...annualReport,
          year: path.year,
          charts: {
            ...annualReport.charts,
            flows: {
              ...annualReport.charts.flows,
              months: annualReport.charts.flows.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
            netWorth: {
              ...annualReport.charts.netWorth,
              months: annualReport.charts.netWorth.months.map((month) => ({
                ...month,
                month: `${path.year}${month.month.slice(4)}`,
              })),
            },
          },
        }),
      ),
    );
    api.readMultiYearReport.mockImplementation(({ query }: { query: { from?: number } }) =>
      Promise.resolve(
        ok(
          query.from === 2025
            ? { ...multiYearReport, from: 2025, years: multiYearReport.years.slice(1) }
            : multiYearReport,
        ),
      ),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé 2024-2026/i });
    api.readAnnualReport.mockClear();
    fireEvent.change(screen.getByLabelText('Depuis'), { target: { value: '2025' } });
    await screen.findByRole('table', { name: /rapport détaillé 2025-2026/i });
    expect(api.readAnnualReport).toHaveBeenCalledWith(
      expect.objectContaining({ path: { year: 2025 } }),
    );
    expect(api.readAnnualReport).toHaveBeenCalledWith(
      expect.objectContaining({ path: { year: 2026 } }),
    );
    expect(api.readAnnualReport).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: { year: 2024 } }),
    );
  });

  it('lets the caller narrow the year range and refetches', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    const fromSelect = screen.getByLabelText('Depuis') as HTMLSelectElement;
    const toSelect = screen.getByLabelText(/jusqu/i) as HTMLSelectElement;
    fireEvent.change(fromSelect, { target: { value: '2025' } });
    await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(api.readMultiYearReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ from: 2025 }) }),
    );
    expect(toSelect).toBeTruthy();
  });

  it('uses availableFrom to select an older 15-year window than the default response', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport détaillé/i });
    const fromSelect = screen.getByLabelText('Depuis') as HTMLSelectElement;
    expect(within(fromSelect).getByRole('option', { name: '2010' })).toBeTruthy();

    fireEvent.change(fromSelect, { target: { value: '2010' } });
    await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(api.readMultiYearReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ from: 2010, to: 2024 }) }),
    );
  });

  describe('mobile cards (below 640 px)', () => {
    it('shows the same partial-year and snapshot/live notes as the table', async () => {
      renderPage();
      const cards = await screen.findByRole('list', { name: /mois de 2024 à 2026/i });
      const items = within(cards).getAllByRole('listitem');
      const year2026Card = items.find((item) => item.textContent?.includes('2026'))!;
      const year2025Card = items.find((item) => item.textContent?.includes('2025'))!;
      expect(year2026Card.textContent).not.toMatch(/partielle/i);
      expect(year2026Card.textContent).toMatch(/8 mois clôturés, 1 en direct/i);
      expect(year2025Card.textContent).not.toMatch(/v1/);
    });
  });

  it('shows the money flow card of the selected years', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Flux de la période' })).toBeTruthy();
    await waitFor(() =>
      expect(api.readReportFlows).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({
            from: `${multiYearReport.from}-01`,
            to: `${multiYearReport.to}-12`,
          }),
        }),
      ),
    );
  });
});
