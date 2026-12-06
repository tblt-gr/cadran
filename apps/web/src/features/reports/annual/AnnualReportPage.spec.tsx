import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import {
  HeaderTitleProvider,
  useHeaderTitleValue,
} from '@/components/layout/header/HeaderTitleContext';
import { multiYearReport } from '@/features/reports/multi-year/multiYearFixtures';
import { annualPreferences, annualReport } from './annualFixtures';
import { BudgetYearPage } from '@/features/budget/year/BudgetYearPage';
import { emptyPeriodFlow } from '@/features/reports/period-flow/periodFlowFixtures';

const api = vi.hoisted(() => ({
  readAnnualReport: vi.fn(),
  readReportFlows: vi.fn(),
  readMultiYearReport: vi.fn(),
  readMonthlyBounds: vi.fn(),
  readAnnualReportPreferences: vi.fn(),
  saveAnnualReportPreferences: vi.fn(),
  explainAnnualReportColumn: vi.fn(),
  listCategories: vi.fn(),
  listAccountGroups: vi.fn(),
  listAccounts: vi.fn(),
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
function HeaderTitleProbe({ path }: { path: string }) {
  return <span data-testid="header-title">{useHeaderTitleValue(path)}</span>;
}

function renderPage(year = 2026) {
  window.history.replaceState({}, '', `/budget/${year}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    ...render(
      <QueryClientProvider client={client}>
        <HeaderTitleProvider>
          <BudgetYearPage today="2026-09-24" year={year} />
          <HeaderTitleProbe path={`/budget/${year}`} />
        </HeaderTitleProvider>
      </QueryClientProvider>,
    ),
    queryClient: client,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  api.readMonthlyBounds.mockResolvedValue(
    ok({ firstDataMonth: '2024-01', currentMonth: '2026-09', timezone: 'Europe/Paris' }),
  );
  api.readReportFlows.mockResolvedValue({
    data: emptyPeriodFlow,
    response: { ok: true, status: 200 },
  });
  api.readAnnualReport.mockResolvedValue(ok(annualReport));
  api.readMultiYearReport.mockResolvedValue(ok({ availableFrom: 2024, from: 2024, to: 2026 }));
  api.readAnnualReportPreferences.mockResolvedValue(ok(annualPreferences));
  api.saveAnnualReportPreferences.mockResolvedValue(ok({ ...annualPreferences, version: 4 }));
  api.listCategories.mockResolvedValue(ok({ items: [], total: 0 }));
  api.listAccountGroups.mockResolvedValue(ok({ items: [], total: 0 }));
  api.listAccounts.mockResolvedValue(ok({ items: [], total: 0 }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AnnualReportPage', () => {
  it('replaces its one named cold-load skeleton and keeps the report during a refetch', async () => {
    let resolveReport: ((value: unknown) => void) | undefined;
    api.readAnnualReport.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReport = resolve;
        }),
    );
    const { queryClient } = renderPage();

    expect(screen.getByTestId('annual-report-skeleton')).toBeTruthy();
    const frozenToggle = within(screen.getByTestId('annual-report-skeleton')).getByRole('button', {
      name: 'Détailler par sous-groupe',
    });
    expect((frozenToggle as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByTestId('annual-report-skeleton').querySelectorAll('[role="status"]'),
    ).toHaveLength(1);
    const placeholders = screen
      .getByTestId('annual-report-skeleton')
      .querySelectorAll<HTMLDetailsElement>('li > details');
    expect(placeholders).toHaveLength(14);
    expect([...placeholders].every((month) => !month.open)).toBe(true);
    // Twelve months, then one card per summary column.
    expect(placeholders[12]!.querySelector('summary h4')).toBeTruthy();
    expect(placeholders[0]!.querySelector('summary h3')?.textContent).toMatch(/janvier/i);
    resolveReport?.(ok(annualReport));
    expect(await screen.findByRole('table', { name: /rapport 2026/i })).toBeTruthy();
    expect(screen.queryByTestId('annual-report-skeleton')).toBeNull();

    api.readAnnualReport.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['annual-report'] });
    await waitFor(() => expect(api.readAnnualReport).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('table', { name: /rapport 2026/i })).toBeTruthy();
    expect(screen.queryByTestId('annual-report-skeleton')).toBeNull();
  });

  it('keeps the budget navigation, year selector and month tabs on the annual view', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    expect(screen.getByTestId('header-title').textContent).toBe('Rapport 2026');
    const year = screen.getByRole('combobox', { name: 'Année' }) as HTMLSelectElement;
    expect(year.value).toBe('2026');
    expect(Array.from(year.options).map((option) => option.value)).toEqual([
      '2026',
      '2025',
      '2024',
    ]);
    expect(screen.getByRole('navigation', { name: 'Budget et transactions' })).toBeTruthy();
    const months = screen.getByRole('navigation', { name: 'Mois du budget' });
    expect(within(months).getByRole('link', { name: 'Janvier' }).getAttribute('href')).toBe(
      '/budget/2026/01',
    );
    expect(screen.queryByRole('combobox', { name: 'Mois' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Suivi du budget' }).getAttribute('href')).toBe(
      '/budget',
    );
  });

  it('keeps the selected past year on the annual view and navigates to another year', async () => {
    renderPage(2025);
    await screen.findByRole('table', { name: /rapport/i });
    expect(screen.getByTestId('header-title').textContent).toBe('Rapport 2025');
    fireEvent.change(screen.getByRole('combobox', { name: 'Année' }), {
      target: { value: '2024' },
    });
    expect(window.location.pathname).toBe('/budget/2024');
  });

  it('switches to the multi-year view through the query string and back', async () => {
    api.readMultiYearReport.mockResolvedValue(ok(multiYearReport));
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    fireEvent.click(screen.getByRole('button', { name: 'Pluriannuel' }));
    expect(window.location.pathname + window.location.search).toBe('/budget/2026?view=multi');
    expect(await screen.findByRole('table', { name: /rapport détaillé/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Annuel' }));
    expect(window.location.search).toBe('');
    expect(await screen.findByRole('table', { name: /rapport 2026/i })).toBeTruthy();
  });

  it('disables the multi-year view while the workspace has a single year of data', async () => {
    api.readMultiYearReport.mockResolvedValue(ok({ availableFrom: 2026, from: 2026, to: 2026 }));
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Pluriannuel' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
  });

  it('renders exact amounts and rates, and a dash with a hidden reason for empty cells', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    expect(within(table).getAllByText(/2\s?000,50/).length).toBeGreaterThan(0);
    expect(within(table).getAllByText(/25,00\s?%/).length).toBeGreaterThan(0);
    // A bare dash named only by its aria-label: no tooltip and no hidden reason text.
    expect(within(table).getAllByLabelText('Non calculable').length).toBeGreaterThan(0);
    expect(within(table).getAllByLabelText('À venir').length).toBe(6);
    expect(within(table).queryByTitle('À venir')).toBeNull();
    expect(within(table).queryByText('À venir')).toBeNull();
    expect(within(table).getAllByText('-').length).toBeGreaterThan(6);
  });

  it('renders the month cards with the same values as the table', async () => {
    renderPage();
    const cards = await screen.findByRole('list', { name: /mois de 2026/i });
    expect(within(cards).getAllByRole('listitem').length).toBeGreaterThanOrEqual(12);
    expect(within(cards).getAllByText(/2\s?000,50/).length).toBeGreaterThan(0);
  });

  it('opens the source of each monthly cell, in the table and in the cards', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const tableLinks = within(table).getAllByRole('link');
    expect(tableLinks.length).toBeGreaterThan(0);
    expect(tableLinks[0]!.getAttribute('href')).toBe('/budget/2026/01');
    const cards = screen.getByRole('list', { name: /mois de 2026/i });
    expect(within(cards).getAllByRole('link')[0]!.getAttribute('href')).toBe('/budget/2026/01');
  });

  it('shows no info button beside a value that is not calculable', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    // cashIncome has a total; cashSavingsRate has none.
    expect(within(table).getAllByRole('button', { name: /expliquer.*revenus/i }).length).toBe(1);
    expect(within(table).queryAllByRole('button', { name: /expliquer.*épargne/i })).toEqual([]);
    const cards = screen.getByRole('list', { name: /mois de 2026/i });
    expect(within(cards).queryAllByRole('button', { name: /expliquer.*épargne/i })).toEqual([]);
  });

  it('lists every top category with its amount and share, without a data disclosure', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    const region = screen.getByRole('region', { name: 'Principales catégories de dépenses' });
    expect(within(region).queryByText('Voir les données')).toBeNull();
    const list = within(region).getByRole('list', { name: 'Principales catégories de dépenses' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Logement'),
      expect.stringContaining('Loisirs'),
      expect.stringContaining('Santé'),
    ]);
    expect(rows[1]?.textContent).toMatch(/600,00/);
    expect(rows[1]?.textContent).toMatch(/3,00\s?%/);
    expect(within(region).queryByRole('button', { name: /voir plus/i })).toBeNull();
  });

  it('shows six categories, then all of them with Voir plus, by keyboard too', async () => {
    const extra = Array.from({ length: 5 }, (_, index) => ({
      categoryId: `x${index}`,
      label: `Extra ${index}`,
      total: '10',
      share: '0.01',
    }));
    const top = annualReport.charts.topExpenseCategories;
    api.readAnnualReport.mockResolvedValue(
      ok({
        ...annualReport,
        charts: {
          ...annualReport.charts,
          topExpenseCategories: {
            ...top,
            items: [...top.items, ...extra],
          },
        },
      }),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    const region = screen.getByRole('region', { name: 'Principales catégories de dépenses' });
    const list = within(region).getByRole('list', { name: 'Principales catégories de dépenses' });
    expect(within(list).getAllByRole('listitem').length).toBe(6);
    const toggle = within(region).getByRole('button', { name: 'Voir plus' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(list.id);
    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle); // a native button turns Enter and Space into a click
    expect(within(list).getAllByRole('listitem').length).toBe(8);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Voir moins');
    fireEvent.click(toggle);
    expect(within(list).getAllByRole('listitem').length).toBe(6);
  });

  it('lists every allocation group, dashing the ones without a value', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    const region = screen.getByRole('region', { name: 'Répartition en fin de période' });
    fireEvent.click(within(region).getByRole('button', { name: 'Détailler par sous-groupe' }));
    expect(within(region).queryByText('Voir les données')).toBeNull();
    const rows = within(
      within(region).getByRole('list', { name: 'Répartition en fin de période' }),
    ).getAllByRole('listitem');
    expect(rows.length).toBe(2);
    expect(rows[1]?.textContent).toContain('Crypto');
    expect(within(rows[1]!).getAllByText('-').length).toBe(2);
    for (const reason of within(rows[1]!).queryAllByText(/Valorisation manquante/))
      expect(reason.className).toContain('sr-only');
  });

  it('starts at the first month with data, when data entry began mid-year', async () => {
    api.readAnnualReport.mockResolvedValue(
      ok({
        ...annualReport,
        rows: annualReport.rows.map((row, index) =>
          index < 4 ? { ...row, state: 'NO_DATA', cells: {} } : row,
        ),
      }),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const labels = within(table.querySelector('tbody')!)
      .getAllByRole('rowheader')
      .map((header) => header.textContent);
    expect(labels).toEqual([
      'mai',
      'juin',
      'juillet',
      'août',
      'septembre',
      'octobre',
      'novembre',
      'décembre',
    ]);
    const cards = screen.getByRole('list', { name: /mois de 2026/i });
    expect(within(cards).queryByRole('heading', { name: 'janvier' })).toBeNull();
  });

  it('puts the institution under an account label and a separator before each column family', async () => {
    api.readAnnualReport.mockResolvedValue(
      ok({
        ...annualReport,
        columns: [
          ...annualReport.columns,
          { id: 'category:c1', label: 'Courses', kind: 'FLOW', assetCode: 'EUR' },
          {
            id: 'account:a1',
            label: 'Livret A',
            kind: 'STOCK',
            assetCode: 'EUR',
            institution: 'Banque Exemple',
          },
        ],
      }),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const headers = within(table.querySelector('thead')!).getAllByRole('columnheader');
    const account = headers.find((header) => header.textContent?.includes('Livret A'))!;
    expect(account.querySelector('small')?.textContent).toBe('Banque Exemple');
    const withSeparator = headers.filter((header) => header.className.includes('groupStart'));
    expect(withSeparator.map((header) => header.textContent)).toEqual([
      'Courses',
      'Livret ABanque Exemple',
    ]);
    expect(headers[1]!.className).not.toContain('groupStart');
  });

  it('titles the columns exactly as the column picker does', async () => {
    api.readAnnualReport.mockResolvedValue(
      ok({
        ...annualReport,
        columns: [
          { id: 'budgetSurplus', label: 'Solde budgétaire', kind: 'FLOW', assetCode: 'EUR' },
          { id: 'axis:FIXED', label: 'Dépenses : Fixe', kind: 'FLOW', assetCode: 'EUR' },
        ],
      }),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const headers = within(table.querySelector('thead')!)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['Mois', 'Excédent', 'Fixe']);
    const cards = screen.getByRole('list', { name: /mois de 2026/i });
    expect(within(cards).queryByText('Solde budgétaire')).toBeNull();
  });

  it('always asks for the running month to be included, and never labels it provisional', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    expect(api.readAnnualReport).toHaveBeenCalledWith(
      expect.objectContaining({ query: { incompleteMonths: 'include' } }),
    );
    expect(screen.queryByRole('button', { name: /mois incomplets/i })).toBeNull();
    expect(within(table).queryByText(/provisoire/i)).toBeNull();
    expect(within(table).getByRole('rowheader', { name: 'septembre' })).toBeTruthy();
  });

  it('shows the mixed policy banner', async () => {
    api.readAnnualReport.mockResolvedValue(
      ok({
        ...annualReport,
        metricPolicy: { state: 'MIXED', version: null, label: null, versions: [1, 2] },
      }),
    );
    renderPage();
    const link = await screen.findByRole('link', { name: /politique d’indicateurs/i });
    expect(link.getAttribute('href')).toBe('/parameters/metric-policy');
  });

  it('offers a retry after an error', async () => {
    api.readAnnualReport.mockResolvedValueOnce(failure(500));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /réessayer/i }));
    expect(await screen.findByRole('table', { name: /rapport 2026/i })).toBeTruthy();
  });

  it('keeps the flows and net worth data in hidden tables, without a disclosure', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    expect(screen.queryByText('Voir les données')).toBeNull();
    expect(document.querySelectorAll('.sr-only table')).toHaveLength(2);
  });

  it('shows every chart whatever the selected columns', async () => {
    api.readAnnualReport.mockResolvedValue(
      ok({ ...annualReport, columns: [annualReport.columns[1]!] }),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    expect(document.querySelectorAll('.sr-only table')).toHaveLength(2);
    expect(screen.queryByText(/sélectionnez les colonnes/i)).toBeNull();
  });

  it('keeps every info button focusable', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const buttons = within(table).getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button.tabIndex).toBeGreaterThanOrEqual(0);
      button.focus();
      expect(document.activeElement).toBe(button);
    }
  });

  it('places the column control above the table, outside it', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const columns = screen.getByRole('button', { name: 'Colonnes' });
    expect(columns.classList.contains('icon-ghost')).toBe(true);
    expect(columns.getAttribute('title')).toBe('Colonnes');
    expect(table.contains(columns)).toBe(false);
    expect(
      screen.getByRole('heading', { name: 'Rapport 2026' }).parentElement?.contains(columns),
    ).toBe(false);
  });

  it('opens the aggregate explanation from a summary cell', async () => {
    api.explainAnnualReportColumn.mockResolvedValue(
      ok({
        column: 'cashIncome',
        kind: 'FLOW',
        formula: 'annual total = sum (backend text)',
        policy: annualReport.metricPolicy,
        months: [
          {
            month: '2026-09',
            state: 'PROVISIONAL',
            value: '1',
            reason: null,
            counted: false,
            exclusionReason: 'PROVISIONAL',
          },
        ],
        aggregate: annualReport.aggregates.cashIncome,
      }),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    fireEvent.click(within(table).getAllByRole('button', { name: /expliquer.*revenus/i })[0]!);
    const dialog = await screen.findByRole('dialog');
    // The column's formula, aggregation rule and scope are French texts, not server sentences.
    expect(await within(dialog).findByText(/Total = somme des valeurs mensuelles/)).toBeTruthy();
    expect(within(dialog).getByText(/^Revenus = somme des entrées comptabilisées/)).toBeTruthy();
    expect(within(dialog).getByText(/^Revenus comptabilisés et non annulés/)).toBeTruthy();
    expect(within(dialog).queryByText(/annual total|server text/)).toBeNull();
    const terms = Array.from(dialog.querySelectorAll('dt'), (term) => term.textContent);
    expect(terms).toEqual([
      'Formule',
      'Règle d’agrégation',
      'Périmètre',
      'Période',
      'Qualité',
      'Politique',
    ]);
    const times = Array.from(dialog.querySelectorAll('time'), (time) => time.textContent);
    expect(times).toEqual(['janv. 2026', 'déc. 2026']);
    expect(within(dialog).getByText('Provisoire')).toBeTruthy();
    // Formula and policy sit under the months table.
    const months = within(dialog).getByRole('table');
    const formula = within(dialog).getByText('Formule');
    expect(months.compareDocumentPosition(formula) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('draws the known explanation rows while the figures load', async () => {
    api.explainAnnualReportColumn.mockReturnValue(new Promise(() => undefined));
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    fireEvent.click(within(table).getAllByRole('button', { name: /expliquer.*revenus/i })[0]!);
    const skeleton = within(screen.getByRole('dialog')).getByTestId('aggregate-explain-skeleton');
    const pairs = Array.from(skeleton.querySelectorAll('dt'), (term) => [
      term.textContent,
      term.nextElementSibling?.textContent !== '',
    ]);
    expect(pairs.slice(0, 5)).toEqual([
      ['Formule', true],
      ['Règle d’agrégation', true],
      ['Périmètre', true],
      ['Période', true],
      ['Qualité', false],
    ]);
    expect(pairs).toHaveLength(6);
    expect(within(skeleton).getAllByText('Formule')).toHaveLength(1);
  });

  it('keeps the table title outside the horizontally scrolling region', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const title = screen.getByRole('heading', { name: 'Rapport 2026' });
    const scroller = table.parentElement as HTMLElement;
    expect(scroller.contains(title)).toBe(false);
    expect(scroller.parentElement?.contains(title)).toBe(true);
  });

  it('offers explanations as circular info buttons with a tooltip', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /rapport 2026/i });
    const button = within(table).getAllByRole('button', { name: /expliquer.*revenus/i })[0]!;
    expect(button.classList.contains('icon-button')).toBe(true);
    expect(button.getAttribute('title')).toBe(button.getAttribute('aria-label'));
    expect(button.textContent).toBe('');
  });

  it('draws the net worth like the dashboard curve and the donuts with a legend', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    const netWorth = screen.getByRole('region', { name: 'Patrimoine net' });
    expect(within(netWorth).getByRole('img', { name: 'Patrimoine net' })).toBeTruthy();
    const allocation = screen.getByRole('region', { name: 'Répartition en fin de période' });
    expect(
      within(allocation).getByRole('list', { name: 'Répartition en fin de période' }),
    ).toBeTruthy();
  });

  it('limits the column picker to 40 columns', async () => {
    const many = Array.from({ length: 40 }, (_, i) => `category:${String(i).padStart(4, '0')}`);
    api.readAnnualReportPreferences.mockResolvedValue(ok({ ...annualPreferences, columns: many }));
    api.listCategories.mockResolvedValue(
      ok({
        items: Array.from({ length: 41 }, (_, i) => ({
          id: String(i).padStart(4, '0'),
          label: `Cat ${i}`,
        })),
        total: 41,
      }),
    );
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    fireEvent.click(screen.getByRole('button', { name: /colonnes/i }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByLabelText('Cat 40');
    expect(within(dialog).getByText('40 / 40')).toBeTruthy();
    expect((within(dialog).getByLabelText('Cat 40') as HTMLInputElement).disabled).toBe(true);
  });

  it('shows the money flow card of the whole year after the charts', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Flux de l’année' })).toBeTruthy();
    await waitFor(() =>
      expect(api.readReportFlows).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ from: '2026-01', to: '2026-12' }),
        }),
      ),
    );
  });
});
