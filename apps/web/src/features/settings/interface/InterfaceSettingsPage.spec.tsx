import { FrozenQueries } from '@/components/layout/frozen-queries/FrozenQueries';
import type { InterfacePreferences } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { setAmountsHidden } from '@/lib/amountPrivacy';
import { InterfaceSettingsPage } from './InterfaceSettingsPage';

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  listAccounts: vi.fn(),
  listGoals: vi.fn(),
  readAnnualReportPreferences: vi.fn(),
  readInterfacePreferences: vi.fn(),
  readMonthlyRecapPreferences: vi.fn(),
  saveInterfacePreferences: vi.fn(),
}));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const defaults: InterfacePreferences = {
  includeUpcoming: true,
  dashboardPins: [
    { kind: 'KPI', key: 'cashIncome' },
    { kind: 'KPI', key: 'budgetExpenses' },
    { kind: 'KPI', key: 'cashSavingsRate' },
  ],
  amountsHidden: false,
  showEmptyTransferAccounts: false,
  showEmergencyFund: true,
  theme: 'dark',
  accent: 'platine',
  language: 'fr',
  performanceColumns: {},
  version: 0,
};

function ok<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

function failure(status: number) {
  return Promise.resolve({
    error: { status },
    response: new Response('{}', { status }),
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

  return {
    invalidate,
    ...render(
      <QueryClientProvider client={queryClient}>
        <InterfaceSettingsPage />
      </QueryClientProvider>,
    ),
  };
}

async function loadedCheckbox() {
  await waitFor(() =>
    expect(
      (
        screen.getByRole('checkbox', {
          name: /Inclure les transactions à venir/,
        }) as HTMLInputElement
      ).disabled,
    ).toBe(false),
  );
  return screen.getByRole('checkbox', { name: /Inclure les transactions à venir/ });
}

function isChecked() {
  return (
    screen.getByRole('checkbox', { name: /Inclure les transactions à venir/ }) as HTMLInputElement
  ).checked;
}

const SECTIONS = ['Général', 'Synthèse', 'Rapports', 'Budget mensuel', 'Portefeuille', 'À propos'];
const headings = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  api.getSession.mockReturnValue(ok({ workspace: { role: 'OWNER' } }));
  api.listAccounts.mockReturnValue(ok({ items: [], total: 0, page: 1, pageSize: 100 }));
  api.listGoals.mockReturnValue(ok({ items: [], total: 0, page: 1, pageSize: 100 }));
  api.readAnnualReportPreferences.mockReturnValue(
    ok({ columns: ['cashIncome'], incompleteMonths: 'include', goalMarks: false, version: 1 }),
  );
  api.readMonthlyRecapPreferences.mockReturnValue(
    ok({ visibleAxes: ['FIXED'], visibleCategoryIds: [], version: 1 }),
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('InterfaceSettingsPage', () => {
  it('retries a change made elsewhere once, on the value read again', async () => {
    api.readInterfacePreferences
      .mockReturnValueOnce(ok(defaults))
      .mockReturnValue(ok({ ...defaults, showEmptyTransferAccounts: true, version: 4 }));
    api.saveInterfacePreferences
      .mockReturnValueOnce(failure(409))
      .mockReturnValue(ok({ ...defaults, includeUpcoming: false, version: 5 }));
    renderPage();

    fireEvent.click(await loadedCheckbox());

    await waitFor(() => expect(api.saveInterfacePreferences).toHaveBeenCalledTimes(2));
    expect(api.saveInterfacePreferences.mock.calls[1]?.[0].body).toEqual({
      ...defaults,
      includeUpcoming: false,
      showEmptyTransferAccounts: true,
      version: 4,
    });
    expect((await screen.findByRole('status')).textContent).toBe(
      'La préférence a été enregistrée.',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('runs two quick changes one after the other so both persist', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    let version = 0;
    api.saveInterfacePreferences.mockImplementation(({ body }: { body: InterfacePreferences }) =>
      ok({ ...body, version: ++version }),
    );
    renderPage();
    await loadedCheckbox();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Masquer les montants' }));
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Afficher les comptes sans mouvement dans les virements',
      }),
    );

    await waitFor(() => expect(api.saveInterfacePreferences).toHaveBeenCalledTimes(2));
    expect(api.saveInterfacePreferences.mock.calls[1]?.[0].body).toMatchObject({
      amountsHidden: true,
      showEmptyTransferAccounts: true,
      version: 1,
    });
    act(() => setAmountsHidden(false));
  });

  it('shows the upcoming checkbox on by default once loaded', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    renderPage();

    const checkbox = await loadedCheckbox();
    expect((checkbox as HTMLInputElement).checked).toBe(true);
    expect((checkbox as HTMLInputElement).disabled).toBe(false);
    expect(screen.getByText(/Le patrimoine et les soldes ne changent pas/)).toBeTruthy();
  });

  it('saves immediately with the stored version, confirms and refreshes monthly figures', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    api.saveInterfacePreferences.mockReturnValue(
      ok({ ...defaults, includeUpcoming: false, version: 1 }),
    );
    const { invalidate } = renderPage();

    fireEvent.click(await loadedCheckbox());

    await waitFor(() =>
      expect(api.saveInterfacePreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { ...defaults, includeUpcoming: false },
        }),
      ),
    );
    expect((await screen.findByRole('status')).textContent).toBe(
      'La préférence a été enregistrée.',
    );
    expect(isChecked()).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['monthly-report'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['goal-evaluations'] });
  });

  it('refetches and explains a stale version', async () => {
    api.readInterfacePreferences.mockReturnValue(ok({ ...defaults, version: 3 }));
    api.saveInterfacePreferences.mockReturnValue(failure(409));
    renderPage();

    fireEvent.click(await loadedCheckbox());

    expect((await screen.findByRole('alert')).textContent).toMatch(/modifié ailleurs/);
    // One silent retry on the value read again, then the message.
    expect(api.saveInterfacePreferences).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(api.readInterfacePreferences).toHaveBeenCalledTimes(3));
  });

  it('keeps the previous value when the save fails', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    api.saveInterfacePreferences.mockReturnValue(failure(500));
    renderPage();

    fireEvent.click(await loadedCheckbox());

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /valeur précédente est conservée/,
    );
    await waitFor(() => expect(isChecked()).toBe(true));
  });

  it('shows a reordered pinned card at once and rolls the order back when the save fails', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    api.saveInterfacePreferences.mockReturnValue(failure(409));
    renderPage();

    const down = await screen.findByRole('button', { name: 'Descendre la carte : Revenus' });
    await waitFor(() => expect((down as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(down);

    expect((await screen.findByRole('alert')).textContent).toMatch(/modifié ailleurs/);
    const labels = () =>
      screen.getByRole('list', { name: 'Cartes de la Synthèse' }).querySelectorAll('li > span')
        .length;
    expect(labels()).toBe(3);
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Monter la carte : Revenus' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true),
    );
  });

  it('renders the four sections in order, before the about card', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    renderPage();
    await loadedCheckbox();

    expect(headings()).toEqual(SECTIONS);
    expect(await screen.findByText('1 colonne affichée : Revenus')).toBeTruthy();
    expect(await screen.findByText('1 axe, 0 catégorie affichés')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Général' }).textContent).toContain(
      'Inclure les transactions à venir',
    );
  });

  it('offers a retry in its own sections without hiding the others', async () => {
    api.readInterfacePreferences.mockReturnValue(failure(500));
    renderPage();

    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(4);
    expect(alerts[0]!.textContent).toContain('n’ont pas pu être chargées');
    expect(screen.getAllByRole('button', { name: 'Réessayer' })).toHaveLength(4);
    expect(headings()).toEqual(SECTIONS);
    expect(await screen.findByText('1 colonne affichée : Revenus')).toBeTruthy();
    expect(await screen.findByText('1 axe, 0 catégorie affichés')).toBeTruthy();
  });

  it('keeps the other sections usable when the report preferences cannot be read', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    api.readAnnualReportPreferences.mockReturnValue(failure(500));
    renderPage();

    await loadedCheckbox();
    expect((await screen.findByRole('alert')).textContent).toContain('préférences du rapport');
    expect(await screen.findByText('1 axe, 0 catégorie affichés')).toBeTruthy();
  });

  it('draws the final page while loading: real chrome, disabled controls, one announcement', () => {
    render(
      <FrozenQueries>
        <InterfaceSettingsPage />
      </FrozenQueries>,
    );

    expect(headings()).toEqual(SECTIONS);
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toEqual([
      'Chargement des préférences d’interface…',
    ]);
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    for (const name of [
      'Rétablir les cartes par défaut',
      'Modifier les colonnes',
      'Modifier l’affichage',
    ]) {
      expect(screen.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    }
    for (const box of screen.getAllByRole<HTMLInputElement>('checkbox')) {
      expect(box.disabled).toBe(true);
    }
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Interface',
      'Catalogue',
      'Modèles',
      'Politique d’indicateurs',
      'Profil',
    ]);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Langue' }).disabled).toBe(true);
    expect(api.readInterfacePreferences).not.toHaveBeenCalled();
  });
  it('hides the emergency fund from the dashboard through the shared write', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    api.saveInterfacePreferences.mockReturnValue(
      ok({ ...defaults, showEmergencyFund: false, version: 1 }),
    );
    renderPage();
    await loadedCheckbox();
    const checkbox = screen.getByRole('checkbox', {
      name: 'Afficher le fonds d’urgence sur la Synthèse',
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);

    await waitFor(() => expect(checkbox.checked).toBe(false));
    expect(api.saveInterfacePreferences.mock.calls[0]?.[0].body).toEqual({
      ...defaults,
      showEmergencyFund: false,
    });
  });
  it('saves a theme and keeps the previous one when the save fails', async () => {
    api.readInterfacePreferences.mockReturnValue(ok(defaults));
    api.saveInterfacePreferences.mockReturnValue(failure(500));
    renderPage();
    await loadedCheckbox();

    fireEvent.click(screen.getByRole('radio', { name: /^Clair/ }));

    expect((await screen.findByRole('alert')).textContent).toContain('La valeur précédente');
    expect(api.saveInterfacePreferences.mock.calls[0]?.[0].body).toEqual({
      ...defaults,
      theme: 'light',
    });
    await waitFor(() =>
      expect((screen.getByRole('radio', { name: /^Sombre/ }) as HTMLInputElement).checked).toBe(
        true,
      ),
    );
  });
});
