import type { Instrument } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { InstrumentsPage } from './InstrumentsPage';

const api = vi.hoisted(() => ({
  createInstrument: vi.fn(),
  deactivateInstrument: vi.fn(),
  listAssets: vi.fn(),
  listInstruments: vi.fn(),
  reactivateInstrument: vi.fn(),
  updateInstrument: vi.fn(),
}));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const instrument: Instrument = {
  id: '00000000-0000-7000-8000-000000000001',
  name: 'ETF Monde',
  isin: 'FR0000120271',
  ticker: 'CW8',
  venueMic: 'XPAR',
  instrumentType: 'ETF',
  assetClass: 'EQUITY',
  region: 'WORLD',
  currencyCode: 'EUR',
  quantityPrecision: 6,
  pricePrecision: 4,
  source: 'MANUAL',
  reviewed: true,
  reviewedAt: '2026-01-01T00:00:00+00:00',
  status: 'ACTIVE',
  used: false,
  version: 1,
};
function success<T>(data: T, status = 200) {
  return Promise.resolve({
    data,
    response: new Response(JSON.stringify(data), {
      status,
      headers: { 'X-List-Revision': 'a'.repeat(64) },
    }),
  });
}
function renderPage() {
  const query = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    ...render(
      <QueryClientProvider client={query}>
        <InstrumentsPage />
      </QueryClientProvider>,
    ),
    queryClient: query,
  };
}
function problem(code: string, status = 409, extra: object = {}) {
  return Promise.resolve({
    error: { code, ...extra },
    response: new Response('', { status, headers: { 'X-List-Revision': 'a'.repeat(64) } }),
  });
}
async function openEdit(name = 'ETF Monde') {
  fireEvent.click(await screen.findByRole('button', { name: `Actions pour ${name}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: `Modifier ${name}` }));
}
async function openStatus(verb = 'Archiver', name = 'ETF Monde') {
  fireEvent.click(await screen.findByRole('button', { name: `Actions pour ${name}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: `${verb} ${name}` }));
}
function setup(items: Instrument[] = [instrument]) {
  api.listAssets.mockResolvedValue(
    success({ items: [{ code: 'EUR', kind: 'FIAT' }], page: 1, pageSize: 100, total: 1 }),
  );
  api.listInstruments.mockImplementation(() =>
    success({ items, page: 1, pageSize: 20, total: items.length }),
  );
}

describe('InstrumentsPage', () => {
  beforeEach(() => window.history.replaceState({}, '', '/investments/instruments'));
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });
  it('offers the investments tabs with Instruments as the current page', async () => {
    setup();
    renderPage();
    await screen.findByText(instrument.name);
    expect(
      screen
        .getByRole('link', { name: `Voir l'instrument ${instrument.name}` })
        .getAttribute('href'),
    ).toBe(`/investments/instruments/${instrument.id}`);
    expect(screen.getByRole('link', { name: 'Instruments' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('link', { name: 'Positions' }).getAttribute('href')).toBe(
      '/investments',
    );
  });
  it('refreshes the holdings once an instrument is archived', async () => {
    setup();
    api.deactivateInstrument.mockImplementation(() =>
      success({ ...instrument, status: 'INACTIVE' }),
    );
    const { queryClient } = renderPage();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await openStatus();
    fireEvent.click(await screen.findByRole('button', { name: 'Archiver' }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['holdings'] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['instrument-holding'] });
  });
  it('replaces its one named cold-load skeleton and keeps instruments during a refetch', async () => {
    api.listAssets.mockResolvedValue(
      success({ items: [{ code: 'EUR', kind: 'FIAT' }], page: 1, pageSize: 100, total: 1 }),
    );
    let resolveInstruments: ((value: unknown) => void) | undefined;
    api.listInstruments.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInstruments = resolve;
        }),
    );
    const { queryClient } = renderPage();

    expect(screen.getByTestId('instruments-skeleton')).toBeTruthy();
    const skeleton = screen.getByTestId('instruments-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(skeleton.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(screen.getByRole('table', { name: 'Instruments' })).toBeTruthy();
    expect(skeleton.querySelectorAll('thead th')).toHaveLength(5);
    resolveInstruments?.(await success({ items: [instrument], page: 1, pageSize: 20, total: 1 }));
    expect(await screen.findByText(instrument.name)).toBeTruthy();
    expect(screen.queryByTestId('instruments-skeleton')).toBeNull();

    api.listInstruments.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['instruments'] });
    await waitFor(() => expect(api.listInstruments).toHaveBeenCalledTimes(2));
    expect(screen.getByText(instrument.name)).toBeTruthy();
    expect(screen.queryByTestId('instruments-skeleton')).toBeNull();
  });

  it('replaces the instruments skeleton with error and empty states', async () => {
    api.listInstruments.mockRejectedValue(new TypeError('offline'));
    const failed = renderPage();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByTestId('instruments-skeleton')).toBeNull();

    failed.unmount();
    api.listInstruments.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 20, total: 0 }),
    );
    renderPage();
    expect(await screen.findByText('Aucun instrument')).toBeTruthy();
    expect(screen.queryByTestId('instruments-skeleton')).toBeNull();
  });
  it('validates the required name and identifier before creating', async () => {
    setup([]);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByText('Le nom est obligatoire.')).toBeTruthy();
    expect(screen.getByText('Un ISIN ou un ticker est obligatoire.')).toBeTruthy();
    expect(api.createInstrument).not.toHaveBeenCalled();
  });
  it('shows duplicate candidates and resubmits the same form only after confirmation', async () => {
    setup([]);
    api.createInstrument
      .mockImplementationOnce(() =>
        Promise.resolve({
          error: {
            code: 'instrument_duplicate_candidates',
            candidates: [
              {
                id: instrument.id,
                name: instrument.name,
                isin: instrument.isin,
                ticker: instrument.ticker,
                status: 'ACTIVE',
              },
            ],
          },
          response: new Response('', { status: 409 }),
        }),
      )
      .mockImplementationOnce(() => success(instrument, 201));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'ETF Monde bis' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'CW8B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('heading', { name: 'Instruments similaires' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Créer quand même' }));
    await waitFor(() => expect(api.createInstrument).toHaveBeenCalledTimes(2));
    expect(api.createInstrument.mock.calls[1]?.[0].body).toMatchObject({
      name: 'ETF Monde bis',
      confirmDuplicate: true,
    });
  });
  it('dismisses duplicate candidates without losing the entered form', async () => {
    setup([]);
    api.createInstrument.mockResolvedValue({
      error: { code: 'instrument_duplicate_candidates', candidates: [] },
      response: new Response('', { status: 409 }),
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'ETF Monde bis' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'CW8B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('heading', { name: 'Instruments similaires' });
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Instruments similaires' })).toBeNull(),
    );
    expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('ETF Monde bis');
  });
  it('requests the selected status filter and keeps the table scrollable at 360px', async () => {
    setup();
    renderPage();
    await screen.findByText('ETF Monde');
    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Archivés' }));
    await waitFor(() =>
      expect(api.listInstruments).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ status: 'inactive' }) }),
      ),
    );
    const table = await screen.findByRole('table');
    expect(table.parentElement?.className).toContain('scroll');
  });
  it('follows the existing ISIN link to the filtered list without a page reload', async () => {
    setup([]);
    api.createInstrument.mockImplementation(() =>
      problem('instrument_isin_exists', 409, { existingId: instrument.id }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Doublon' } });
    fireEvent.change(screen.getByLabelText('ISIN'), { target: { value: 'fr0000120271' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Voir l’instrument existant' }));
    await waitFor(() =>
      expect(api.listInstruments).toHaveBeenLastCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ q: 'FR0000120271', status: 'all' }),
        }),
      ),
    );
    expect(window.location.pathname + window.location.search).toBe(
      '/investments/instruments?q=FR0000120271&status=all',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((screen.getByLabelText('Rechercher un instrument') as HTMLInputElement).value).toBe(
      'FR0000120271',
    );
  });
  it('reads the search and status from the URL on first render', async () => {
    window.history.replaceState({}, '', '/investments/instruments?q=CW8&status=inactive');
    setup();
    renderPage();
    await waitFor(() =>
      expect(api.listInstruments).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ q: 'CW8', status: 'inactive' }),
        }),
      ),
    );
  });
  it('clears a stale status error when the status dialog is closed and reopened', async () => {
    setup();
    api.deactivateInstrument.mockImplementation(() => problem('server_error', 500));
    renderPage();
    await openStatus();
    fireEvent.click(await screen.findByRole('button', { name: 'Archiver' }));
    await screen.findByText('La modification est indisponible. Réessayez.');
    fireEvent.keyDown(document, { key: 'Escape' });
    await openStatus();
    expect(screen.queryByText('La modification est indisponible. Réessayez.')).toBeNull();
  });
  it('refetches, closes the dialog and explains a stale status change', async () => {
    setup();
    api.deactivateInstrument.mockImplementation(() => problem('instrument_already_inactive'));
    renderPage();
    await openStatus();
    const calls = api.listInstruments.mock.calls.length;
    fireEvent.click(await screen.findByRole('button', { name: 'Archiver' }));
    expect(await screen.findByText(/Cet instrument a déjà été modifié/)).toBeTruthy();
    await waitFor(() => expect(api.listInstruments.mock.calls.length).toBeGreaterThan(calls));
    expect(screen.queryByRole('button', { name: 'Archiver' })).toBeNull();
  });
  it.each([
    ['invalid_instrument_isin', 'Cet ISIN est invalide.'],
    ['invalid_instrument_ticker', 'Ce ticker est invalide.'],
    ['invalid_instrument_venue', 'Ce code MIC est invalide.'],
  ])('shows %s on its own field', async (code, message) => {
    setup([]);
    api.createInstrument.mockImplementation(() => problem(code, 422));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const text = await screen.findByText(message);
    expect(text.closest('label')).toBeTruthy();
  });
  it.each([
    ['stale_instrument_version', 'modifié ailleurs'],
    ['instrument_identity_locked', 'figés'],
    ['instrument_limit_reached', 'limite'],
  ])('maps %s to a specific message', async (code, fragment) => {
    setup([]);
    api.createInstrument.mockImplementation(() => problem(code));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toContain(fragment);
  });
  it('sends one Idempotency-Key per creation and reuses it when the same body is retried', async () => {
    setup([]);
    api.createInstrument
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockImplementation(() => success(instrument, 201));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.createInstrument).toHaveBeenCalledTimes(2));

    const keys = api.createInstrument.mock.calls.map(
      ([options]) => options.headers['Idempotency-Key'],
    );
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
  });
  it('shows a network message when the save request fails', async () => {
    setup([]);
    api.createInstrument.mockRejectedValue(new TypeError('offline'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toContain('connexion');
  });
  it('explains a price precision outside 0-12 instead of silently blocking', async () => {
    setup([]);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier instrument' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Ticker'), { target: { value: 'X' } });
    fireEvent.click(screen.getByText('Champs avancés'));
    fireEvent.change(screen.getByLabelText('Précision des prix'), { target: { value: '13' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getAllByText('La précision doit être comprise entre 0 et 12.')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Précision des quantités'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getAllByText('La précision doit être comprise entre 0 et 12.')).toHaveLength(2);
    expect(api.createInstrument).not.toHaveBeenCalled();
  });
  it('keeps loaded rows after a concurrent deletion and restarts explicitly', async () => {
    setup();
    api.listInstruments
      .mockImplementationOnce(() =>
        success({ items: [instrument], page: 1, pageSize: 20, total: 21 }),
      )
      .mockResolvedValueOnce({
        error: { type: '/problems/lists.revision_stale' },
        response: new Response(null, { status: 409 }),
      })
      .mockImplementation(() => success({ items: [instrument], page: 1, pageSize: 20, total: 1 }));
    renderPage();
    await screen.findByText('ETF Monde');
    fireEvent.click(screen.getByRole('button', { name: 'Afficher plus' }));
    expect(await screen.findByText(/La liste a changé/)).toBeTruthy();
    expect(screen.getByText('ETF Monde')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recharger la liste' }));
    await screen.findByText('ETF Monde');
    expect(api.listInstruments).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ page: 1 }),
        headers: { 'X-List-Revision': 'start' },
      }),
    );
    expect(screen.queryByRole('button', { name: 'Afficher plus' })).toBeNull();
  });
  it('labels the duplicate confirmation as saving when editing', async () => {
    setup();
    api.updateInstrument.mockImplementation(() =>
      problem('instrument_duplicate_candidates', 409, { candidates: [] }),
    );
    renderPage();
    await openEdit();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('button', { name: 'Enregistrer quand même' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Créer quand même' })).toBeNull();
  });

  it('writes the filters to the URL without adding history and restores them', async () => {
    setup();
    window.history.replaceState({}, '', '/investments/instruments?keep=1#part');
    const entries = window.history.length;
    const first = renderPage();
    await screen.findByText(instrument.name);

    fireEvent.change(screen.getByLabelText('Rechercher un instrument'), {
      target: { value: 'monde' },
    });
    await waitFor(() => expect(window.location.search).toBe('?keep=1&q=monde'));
    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Tous' }));
    await waitFor(() => expect(window.location.search).toBe('?keep=1&q=monde&status=all'));
    expect(window.location.hash).toBe('#part');
    expect(window.history.length).toBe(entries);

    first.unmount();
    renderPage();
    expect((screen.getByLabelText('Rechercher un instrument') as HTMLInputElement).value).toBe(
      'monde',
    );
    await waitFor(() =>
      expect(api.listInstruments.mock.lastCall?.[0].query).toMatchObject({
        q: 'monde',
        status: 'all',
      }),
    );

    fireEvent.change(screen.getByLabelText('Rechercher un instrument'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Actifs' }));
    await waitFor(() => expect(window.location.search).toBe('?keep=1'));
  });
});
