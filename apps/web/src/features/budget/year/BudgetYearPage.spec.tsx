import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { annualPreferences, annualReport } from '@/features/reports/annual/annualFixtures';
import { multiYearReport } from '@/features/reports/multi-year/multiYearFixtures';
import { BudgetYearPage } from './BudgetYearPage';
import { emptyPeriodFlow } from '@/features/reports/period-flow/periodFlowFixtures';

const api = vi.hoisted(() => ({
  listGoalEvaluations: vi.fn(),
  listGoals: vi.fn(),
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

vi.mock('@/features/goals/goal-panel/GoalPanel', () => ({
  GoalPanel: ({ scope }: { scope: { kind: string; year: number } }) => (
    <div role="dialog" aria-label={`Panneau ${scope.kind} ${scope.year}`} />
  ),
}));

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } });
const url = () => window.location.pathname + window.location.search;

function renderPage(search = '') {
  window.history.replaceState({}, '', `/budget/2026${search}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BudgetYearPage today="2026-09-24" year={2026} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.listGoals.mockResolvedValue(ok({ items: [] }));
  api.listGoalEvaluations.mockResolvedValue(ok({ months: [], years: [] }));
  api.readReportFlows.mockResolvedValue({
    data: emptyPeriodFlow,
    response: { ok: true, status: 200 },
  });
  api.readAnnualReport.mockResolvedValue(ok(annualReport));
  api.readMultiYearReport.mockResolvedValue(ok(multiYearReport));
  api.readMonthlyBounds.mockResolvedValue(
    ok({ firstDataMonth: '2024-01', currentMonth: '2026-09', timezone: 'Europe/Paris' }),
  );
  api.readAnnualReportPreferences.mockResolvedValue(ok(annualPreferences));
  api.saveAnnualReportPreferences.mockResolvedValue(ok(annualPreferences));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

describe('BudgetYearPage', () => {
  it('counts the yearly goals over the selected years of the multi-year view', async () => {
    const item = (status: string) => ({
      goalId: status,
      label: status,
      periodicity: 'YEARLY',
      status,
    });
    api.listGoalEvaluations.mockImplementation(({ query }: { query: { from: string } }) =>
      Promise.resolve(
        ok({
          months: [],
          years: [
            {
              period: query.from.slice(0, 4),
              items: query.from.startsWith('2025') ? [item('MET'), item('MISSED')] : [],
            },
          ],
        }),
      ),
    );
    renderPage('?view=multi&from=2025&to=2026');
    expect(
      await screen.findByRole('button', { name: 'Objectifs : 1 sur 2 atteints' }),
    ).toBeTruthy();
    // One request per selected year for the counter.
    expect(api.listGoalEvaluations.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('does not request the goals list for the header counter, only the evaluations', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    await waitFor(() => expect(api.listGoalEvaluations).toHaveBeenCalled());
    expect(api.listGoals).not.toHaveBeenCalled();
  });

  it('counts the yearly goals met on the header button, monthly ones excluded', async () => {
    const item = (id: string, status: string, periodicity: string) => ({
      goalId: id,
      label: id,
      periodicity,
      status,
    });
    api.listGoalEvaluations.mockResolvedValue(
      ok({
        months: [{ period: '2026-01', items: [item('m', 'MET', 'MONTHLY')] }],
        years: [
          {
            period: '2026',
            items: [item('y1', 'MET', 'YEARLY'), item('y2', 'MISSED', 'YEARLY')],
          },
        ],
      }),
    );
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Objectifs : 1 sur 2 atteints' }),
    ).toBeTruthy();
  });

  it('opens the goals panel of the year from the header button and reopens it on reload', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    const opener = screen.getByRole('button', { name: 'Objectifs' });
    await waitFor(() => expect(opener.hasAttribute('disabled')).toBe(false));
    fireEvent.click(opener);
    expect(await screen.findByRole('dialog', { name: 'Panneau year 2026' })).toBeTruthy();
    expect(url()).toBe('/budget/2026?panel=goals');

    cleanup();
    renderPage('?panel=goals');
    expect(await screen.findByRole('dialog', { name: 'Panneau year 2026' })).toBeTruthy();
  });

  it('shows the compact annual report by default, without any query string', async () => {
    renderPage();
    expect(await screen.findByRole('table', { name: /rapport 2026/i })).toBeTruthy();
    expect(url()).toBe('/budget/2026');
    expect(screen.getByRole('link', { name: 'Suivi du budget' }).getAttribute('href')).toBe(
      '/budget',
    );
  });

  it('writes the multi-year mode to the query string and clears it on the way back', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    fireEvent.click(screen.getByRole('button', { name: 'Pluriannuel' }));
    expect(url()).toBe('/budget/2026?view=multi');
    expect(await screen.findByRole('table', { name: /rapport détaillé/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Annuel' }));
    expect(url()).toBe('/budget/2026');
    expect(await screen.findByRole('table', { name: /rapport 2026/i })).toBeTruthy();
  });

  it('keeps month tabs and the report view buttons on phones', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 47.999rem)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    expect(screen.queryByRole('combobox', { name: 'Mois' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Mois du budget' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Type de rapport' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pluriannuel' }));
    expect(url()).toBe('/budget/2026?view=multi');
    expect(await screen.findByRole('table', { name: /rapport détaillé/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Annuel' }));
    expect(url()).toBe('/budget/2026');
  });

  it('writes the year range to the query string', async () => {
    renderPage('?view=multi');
    await screen.findByRole('table', { name: /rapport détaillé/i });
    fireEvent.change(screen.getByLabelText('Depuis'), { target: { value: '2025' } });
    expect(url()).toMatch(/^\/budget\/2026\?view=multi&from=2025&to=\d{4}$/);
  });

  it('reads the range from the query string and asks the backend for it', async () => {
    renderPage('?view=multi&from=2025&to=2026');
    await screen.findByRole('table', { name: /rapport détaillé/i });
    expect(api.readMultiYearReport).toHaveBeenCalledWith(
      expect.objectContaining({ query: { incompleteMonths: 'exclude', from: 2025, to: 2026 } }),
    );
  });

  it('falls back to the backend default bounds when from and to are missing or half given', async () => {
    renderPage('?view=multi&from=2025');
    await screen.findByRole('table', { name: /rapport détaillé/i });
    for (const call of api.readMultiYearReport.mock.calls) {
      expect(call[0].query).toEqual({ incompleteMonths: 'exclude' });
    }
  });

  it('follows the browser history (popstate) between the two views', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    act(() => {
      window.history.pushState({}, '', '/budget/2026?view=multi');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByRole('table', { name: /rapport détaillé/i })).toBeTruthy();
    act(() => {
      window.history.pushState({}, '', '/budget/2026');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByRole('table', { name: /rapport 2026/i })).toBeTruthy();
  });

  it('drops the multi-year view when the year select changes: it lands on the compact annual report', async () => {
    renderPage('?view=multi&from=2024&to=2026');
    await screen.findByRole('group', { name: /type de rapport/i });
    await waitFor(() =>
      expect(
        Array.from((screen.getByRole('combobox', { name: 'Année' }) as HTMLSelectElement).options)
          .map((option) => option.value)
          .includes('2025'),
      ).toBe(true),
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Année' }), {
      target: { value: '2025' },
    });
    expect(url()).toBe('/budget/2025');
  });

  it('disables the multi-year view when the workspace has a single year of data', async () => {
    api.readMultiYearReport.mockResolvedValue(ok({ availableFrom: 2026, from: 2026, to: 2026 }));
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Pluriannuel' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
  });

  it('reads the range as "Depuis [année] jusqu’à [année]" in the same row as the view switch', async () => {
    renderPage('?view=multi&from=2025&to=2026');
    await screen.findByRole('table', { name: /rapport détaillé/i });
    const from = screen.getByLabelText('Depuis') as HTMLSelectElement;
    const to = screen.getByLabelText('jusqu’à') as HTMLSelectElement;
    expect([from.value, to.value]).toEqual(['2025', '2026']);
    const row = screen.getByRole('group', { name: /type de rapport/i }).parentElement!;
    expect(row.contains(from)).toBe(true);
    expect(row.contains(screen.getByRole('button', { name: 'Colonnes' }))).toBe(true);
  });

  it('shows no range or display controls on the annual view', async () => {
    renderPage();
    await screen.findByRole('table', { name: /rapport 2026/i });
    expect(screen.queryByLabelText('Depuis')).toBeNull();
  });
});
