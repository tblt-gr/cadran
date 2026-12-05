import type { AnnualReportPreferences } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ReportPreferencesControls } from '@/features/budget/year/report-preferences-controls/ReportPreferencesControls';
import { ReportDisplaySettings } from './ReportDisplaySettings';

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  readAnnualReportPreferences: vi.fn(),
  saveAnnualReportPreferences: vi.fn(),
  listCategories: vi.fn(),
  listAccountGroups: vi.fn(),
  listAccounts: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } });
const failure = (status: number) => ({ error: { status }, response: { ok: false, status } });
const page = <T,>(items: T[]) => ok({ items, total: items.length, pageSize: 100 });

let stored: AnnualReportPreferences;

function renderSettings(extra: React.ReactNode = null) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ReportDisplaySettings />
      {extra}
    </QueryClientProvider>,
  );
}

const marks = () =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: /Afficher les objectifs/ });
const editButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Modifier les colonnes' });
const ready = () => waitFor(() => expect(editButton().disabled).toBe(false));

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  stored = {
    columns: ['cashIncome', 'axis:FIXED', 'category:rent', 'budgetExpenses'],
    incompleteMonths: 'exclude',
    goalMarks: false,
    showChanges: false,
    version: 3,
  };
  api.getSession.mockResolvedValue(ok({ workspace: { role: 'OWNER' } }));
  api.readAnnualReportPreferences.mockImplementation(async () => ok(stored));
  api.saveAnnualReportPreferences.mockImplementation(async ({ body }) => {
    stored = { ...body, version: stored.version + 1 };
    return ok(stored);
  });
  api.listCategories.mockResolvedValue(page([{ id: 'rent', label: 'Loyer' }]));
  api.listAccountGroups.mockResolvedValue(page([]));
  api.listAccounts.mockResolvedValue(page([]));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ReportDisplaySettings', () => {
  it('keeps the real controls, disabled, with the summary as a block while loading', () => {
    api.readAnnualReportPreferences.mockReturnValue(new Promise(() => undefined));
    renderSettings();

    expect(editButton().disabled).toBe(true);
    expect(marks().disabled).toBe(true);
    expect(document.querySelector('p [data-skeleton]')).toBeTruthy();
  });

  it('summarizes the column count with the first titles, workspace entries included', async () => {
    renderSettings();

    expect(await screen.findByText('4 colonnes affichées : Revenus, Fixe, Loyer…')).toBeTruthy();
  });

  it('saves the goal marks with the stored columns and version', async () => {
    renderSettings();
    await ready();

    fireEvent.click(marks());

    await waitFor(() =>
      expect(api.saveAnnualReportPreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            columns: ['cashIncome', 'axis:FIXED', 'category:rent', 'budgetExpenses'],
            incompleteMonths: 'exclude',
            goalMarks: true,
            version: 3,
          },
        }),
      ),
    );
    expect((await screen.findByRole('status')).textContent).toContain(
      'La préférence a été enregistrée.',
    );
    expect(marks().checked).toBe(true);
  });

  it('shares one state with the report toolbar, in both directions', async () => {
    renderSettings(<ReportPreferencesControls />);
    await ready();
    const toolbar = screen.getByRole('button', { name: 'Repères d’objectifs' });

    fireEvent.click(marks());
    await waitFor(() => expect(toolbar.getAttribute('aria-pressed')).toBe('true'));

    await waitFor(() => expect((toolbar as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(toolbar);
    await waitFor(() => expect(marks().checked).toBe(false));
  });

  it('saves the columns chosen in the shared picker and updates the summary', async () => {
    renderSettings();
    await ready();

    fireEvent.click(editButton());
    const dialog = screen.getByRole('dialog', { name: 'Colonnes du rapport' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retirer : Dépenses' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('3 colonnes affichées : Revenus, Fixe, Loyer')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains a stale version and reloads the current value', async () => {
    renderSettings();
    await ready();
    api.saveAnnualReportPreferences.mockImplementationOnce(async () => {
      stored = { ...stored, columns: ['endNetWorth'], version: 9 };
      return failure(409);
    });

    fireEvent.click(marks());

    expect((await screen.findByRole('status')).textContent).toContain('ont changé ailleurs');
    expect(await screen.findByText(/^1 colonne affichée : /)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('refuses a picker draft opened before another change', async () => {
    renderSettings();
    await ready();
    fireEvent.click(editButton());
    api.saveAnnualReportPreferences.mockResolvedValueOnce(failure(409));

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Enregistrer' }),
    );

    expect(await screen.findByText(/ont changé ailleurs/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.saveAnnualReportPreferences).toHaveBeenCalledWith(
      expect.objectContaining({ body: expect.objectContaining({ version: 3 }) }),
    );
  });

  it('shows a failed save and keeps the previous value', async () => {
    renderSettings();
    await ready();
    api.saveAnnualReportPreferences.mockResolvedValueOnce(failure(500));

    fireEvent.click(marks());

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Les repères d’objectifs n’ont pas pu être enregistrés.',
    );
    expect(marks().checked).toBe(false);
  });

  it('offers a retry when the preferences cannot be read', async () => {
    api.readAnnualReportPreferences.mockResolvedValueOnce(failure(500));
    renderSettings();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Les préférences du rapport n’ont pas pu être chargées.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    await ready();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is read-only for anyone but the owner', async () => {
    api.getSession.mockResolvedValue(ok({ workspace: { role: 'VIEWER' } }));
    renderSettings();

    await screen.findByText(/^4 colonnes affichées/);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Modifier les colonnes' })).toBeNull(),
    );
    expect(marks().disabled).toBe(true);
  });
});
