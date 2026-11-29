import type { Account, Category, Recurrence, RecurrenceCandidate } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { RecurrencesPage } from './RecurrencesPage';

const api = vi.hoisted(() => ({
  archiveRecurrence: vi.fn(),
  confirmRecurrence: vi.fn(),
  detectRecurrenceCandidates: vi.fn(),
  dismissRecurrenceCandidate: vi.fn(),
  listAccounts: vi.fn(),
  listCategories: vi.fn(),
  listRecurrenceOccurrences: vi.fn(),
  listRecurrences: vi.fn(),
  restoreRecurrence: vi.fn(),
  restoreRecurrenceCandidate: vi.fn(),
  updateRecurrence: vi.fn(),
}));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

function success<T>(data: T, status = 200) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status }) });
}

const account: Account = {
  id: '00000000-0000-7000-8000-000000000011',
  label: 'Compte courant',
  assetCode: 'EUR',
  kind: 'CURRENT',
  productCode: null,
  productModelId: null,
  institution: null,
  maskedIdentifier: null,
  valuationMode: 'TRANSACTIONS',
  liquidityLevel: 'IMMEDIATE',
  includeInNetWorth: true,
  includeInEmergencyFund: false,
  openedOn: '2025-01-01',
  closedOn: null,
  status: 'ACTIVE',
  netWorthSign: 1,
  used: false,
  isPrimary: false,
  editable: true,
  kindEditable: true,
  kindEditReason: null,
  version: 1,
  archivedAt: null,
  primaryGroupId: null,
  share: { ratio: null, percent: null, percentDisplay: null, reason: 'MISSING_VALUATION' },
  valuation: {
    accountId: '00000000-0000-7000-8000-000000000011',
    requestedOn: '2026-06-04',
    asOf: '2026-06-04',
    amount: { value: '100.00', assetCode: 'EUR' },
    display: { value: '100.00', assetCode: 'EUR' },
    belowDisplayStep: false,
    basis: 'SNAPSHOT',
    derivation: null,
    reason: null,
    source: 'MANUAL',
    ageDays: 0,
    quality: 'CURRENT',
    reconciliationStatus: 'UNRECONCILED',
    snapshotId: '00000000-0000-7000-8000-000000000012',
    version: 1,
  },
};

const candidate: RecurrenceCandidate = {
  fingerprint: 'a'.repeat(64),
  accountId: account.id,
  counterparty: 'Netflix',
  intervalKind: 'MONTHLY',
  medianAmount: { value: '-14.99', assetCode: 'EUR' },
  tolerance: { value: '0.30', assetCode: 'EUR' },
  occurrenceCount: 6,
  firstSeenOn: '2026-01-04',
  lastSeenOn: '2026-06-04',
  confidence: 'HIGH',
  confidenceReason: null,
};

const archivedRecurrence: Recurrence = {
  id: '00000000-0000-7000-8000-000000000013',
  accountId: account.id,
  label: 'Netflix',
  counterparty: 'Netflix',
  expectedAmount: { value: '-14.99', assetCode: 'EUR' },
  amountTolerance: { value: '0.30', assetCode: 'EUR' },
  intervalKind: 'MONTHLY',
  dayOfPeriod: 4,
  nextExpectedOn: '2026-07-04',
  confirmedAt: '2026-06-04T09:00:00+02:00',
  createdAt: '2026-06-04T09:00:00+02:00',
  updatedAt: '2026-06-04T09:00:00+02:00',
  version: 2,
  archivedAt: '2026-06-05T09:00:00+02:00',
  autoCreate: false,
  categoryId: null,
  note: null,
  paymentMethod: null,
};

const housing = {
  id: '00000000-0000-7000-8000-000000000021',
  type: 'EXPENSE',
  label: 'Logement',
  archivedAt: null,
  color: '#2E7D32',
  effectiveColor: '#2E7D32',
  effectiveIcon: null,
  icon: null,
} as unknown as Category;

const autoRecurrence: Recurrence = {
  ...archivedRecurrence,
  archivedAt: null,
  autoCreate: true,
  categoryId: housing.id,
  note: 'Loyer appartement',
  paymentMethod: 'DIRECT_DEBIT',
};

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <RecurrencesPage />
      </QueryClientProvider>,
    ),
    queryClient,
  };
}

/** Opens the first row menu, then picks one of its actions. */
async function chooseAction(name: RegExp) {
  const triggers = await screen.findAllByRole('button', { name: /^Actions pour/ });
  fireEvent.click(triggers[0]!);
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

describe('RecurrencesPage', () => {
  beforeEach(() => {
    api.listCategories.mockImplementation(() =>
      success({ items: [housing], page: 1, pageSize: 100, total: 1 }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('replaces its one named cold-load skeleton and keeps recurrences during a refetch', async () => {
    let resolveRecurrences: ((value: unknown) => void) | undefined;
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRecurrences = resolve;
        }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    const { queryClient } = renderPage();

    expect(screen.getByTestId('recurrences-skeleton')).toBeTruthy();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    resolveRecurrences?.({
      data: { items: [archivedRecurrence], page: 1, pageSize: 100, total: 1 },
      response: new Response('{}', { status: 200 }),
    });
    expect(await screen.findByText(archivedRecurrence.label)).toBeTruthy();
    expect(screen.queryByTestId('recurrences-skeleton')).toBeNull();

    api.listRecurrences.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['recurrences'] });
    await waitFor(() => expect(api.listRecurrences).toHaveBeenCalledTimes(2));
    expect(screen.getByText(archivedRecurrence.label)).toBeTruthy();
    expect(screen.queryByTestId('recurrences-skeleton')).toBeNull();
  });

  it('replaces the recurrences skeleton with an error state after a failed cold read', async () => {
    api.detectRecurrenceCandidates.mockRejectedValue(new TypeError('offline'));
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Récurrences indisponibles' })).toBeTruthy();
    expect(screen.queryByTestId('recurrences-skeleton')).toBeNull();
  });

  it('draws no suggestion section when the scan finds nothing', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Aucune récurrence confirmée' }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Mouvements réguliers détectés' })).toBeNull();
    expect(screen.queryByText(/Aucune proposition à confirmer/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Aucune récurrence confirmée' })).toBeTruthy();
  });

  it('opens a shared confirmation modal and submits exact server strings', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.confirmRecurrence.mockImplementation(({ body }) =>
      success({ id: 'recurrence', ...body }, 201),
    );
    renderPage();

    await chooseAction(/^Confirmer/);
    expect(screen.getByRole('dialog', { name: 'Nouvelle récurrence' })).toBeTruthy();
    expect(screen.getByText('Création')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.confirmRecurrence).toHaveBeenCalledOnce());
    expect(api.confirmRecurrence.mock.calls[0]?.[0].body).toMatchObject({
      accountId: account.id,
      amountTolerance: '0.30',
      expectedAmount: '-14.99',
      intervalKind: 'MONTHLY',
    });
    // The detection still answers with the candidate, yet it is no longer a suggestion.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Nouvelle récurrence' })).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: /^Actions pour Netflix/ })).toBeNull();
    expect(
      await screen.findByRole('heading', { name: 'Aucune récurrence confirmée' }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Mouvements réguliers détectés' })).toBeNull();
  });

  it('colours the amount red for an expense and green for an income', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({
        items: [
          {
            ...archivedRecurrence,
            archivedAt: null,
            label: 'Salaire',
            expectedAmount: { value: '2450.00', assetCode: 'EUR' },
          },
        ],
        page: 1,
        pageSize: 100,
        total: 1,
      }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    await screen.findByText('Salaire');
    expect(document.querySelector('[data-sign="outflow"]')?.textContent).toMatch(/14,99/);
    expect(document.querySelector('[data-sign="inflow"]')?.textContent).toMatch(/2\s?450,00/);
  });

  it('types a recurring expense without its minus and submits it negative', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.confirmRecurrence.mockImplementation(({ body }) =>
      success({ id: 'recurrence', ...body }, 201),
    );
    renderPage();

    await chooseAction(/^Confirmer/);
    const amount = screen.getByLabelText('Montant attendu') as HTMLInputElement;
    expect(amount.value).toBe('14.99');
    expect((screen.getByLabelText('Nature') as HTMLSelectElement).value).toBe('OUTFLOW');
    expect(screen.getByText(/Sortie enregistrée/).textContent).toMatch(/-14,99/);

    fireEvent.change(amount, { target: { value: '-20.50' } });
    fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.confirmRecurrence).toHaveBeenCalledOnce());
    expect(api.confirmRecurrence.mock.calls[0]?.[0].body.expectedAmount).toBe('-20.50');
  });

  it.each(['', '0', '-', '1,2'])(
    'offers both category types for amount %s with no direction and validates a known sign',
    async (unknownAmount) => {
      const income = { ...housing, id: 'income', label: 'Salaire', type: 'INCOME' as const };
      api.listCategories.mockImplementation(({ query }) => {
        const items = [housing, income].filter(
          (category) => !query.type || category.type === query.type,
        );
        return success({ items, page: 1, pageSize: 50, total: items.length });
      });
      api.detectRecurrenceCandidates.mockImplementation(() =>
        success({ items: [candidate], partial: false }),
      );
      api.listRecurrences.mockImplementation(() =>
        success({ items: [], page: 1, pageSize: 100, total: 0 }),
      );
      api.listAccounts.mockImplementation(() =>
        success({ items: [account], page: 1, pageSize: 100, total: 1 }),
      );
      renderPage();
      await chooseAction(/^Confirmer/);
      fireEvent.change(screen.getByLabelText('Nature'), { target: { value: '' } });
      fireEvent.change(screen.getByLabelText('Montant attendu'), {
        target: { value: unknownAmount },
      });
      fireEvent.focus(screen.getByRole('combobox', { name: 'Catégorie' }));
      expect(await screen.findByRole('option', { name: 'Logement' })).toBeTruthy();
      expect(screen.getByRole('option', { name: 'Salaire' })).toBeTruthy();
      fireEvent.mouseDown(screen.getByRole('option', { name: 'Salaire' }));
      fireEvent.change(screen.getByLabelText('Montant attendu'), { target: { value: '-10' } });
      fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect(
        screen.getByText('Cette catégorie ne correspond pas au sens du montant.'),
      ).toBeTruthy();
      expect(api.confirmRecurrence).not.toHaveBeenCalled();
    },
  );

  it('refuses a zero amount', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    await chooseAction(/^Confirmer/);
    fireEvent.change(screen.getByLabelText('Nature'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Montant attendu'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(api.confirmRecurrence).not.toHaveBeenCalled();
  });

  it('sends one Idempotency-Key per confirmation and reuses it when the same body is retried', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.confirmRecurrence
      .mockImplementationOnce(() =>
        Promise.resolve({
          error: { type: 'about:blank', title: 'Unavailable', status: 503 },
          response: new Response(null, { status: 503 }),
        }),
      )
      .mockImplementation(({ body }) => success({ id: 'recurrence', ...body }, 201));
    renderPage();

    await chooseAction(/^Confirmer/);
    fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.confirmRecurrence).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(api.confirmRecurrence).toHaveBeenCalledTimes(2));

    const keys = api.confirmRecurrence.mock.calls.map(
      ([options]) => options.headers['Idempotency-Key'],
    );
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
  });

  it('shows archived recurrences on demand and opens occurrences in the shared modal', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(({ query }) =>
      query.includeArchived
        ? success({ items: [archivedRecurrence], page: 1, pageSize: 100, total: 1 })
        : success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.listRecurrenceOccurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    renderPage();
    await waitFor(() => expect(screen.queryByTestId('recurrences-skeleton')).toBeNull());

    fireEvent.click(await screen.findByRole('button', { name: 'Voir les récurrences archivées' }));
    expect(await screen.findByRole('heading', { name: 'Récurrences archivées' })).toBeTruthy();

    await chooseAction(/^Voir les échéances/);
    expect(await screen.findByRole('dialog', { name: 'Échéances de Netflix' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Nouvelle récurrence' })).toBeNull();
  });

  it('restores an archived recurrence and reports success', async () => {
    let restored = false;
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(({ query }) =>
      query.includeArchived
        ? success({
            items: restored ? [] : [archivedRecurrence],
            page: 1,
            pageSize: 100,
            total: restored ? 0 : 1,
          })
        : success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.restoreRecurrence.mockImplementation(() => {
      restored = true;

      return success({ ...archivedRecurrence, archivedAt: null, version: 3 });
    });
    renderPage();
    await waitFor(() => expect(screen.queryByTestId('recurrences-skeleton')).toBeNull());

    fireEvent.click(await screen.findByRole('button', { name: 'Voir les récurrences archivées' }));
    await chooseAction(/^Restaurer/);

    await waitFor(() =>
      expect(api.restoreRecurrence).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: archivedRecurrence.id },
          body: { version: archivedRecurrence.version },
        }),
      ),
    );
    expect(await screen.findByText('La récurrence a été restaurée.')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Aucune récurrence archivée' })).toBeTruthy();
  });

  it('offers the automatic creation unchecked by default with its month-only hint and sends it', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.confirmRecurrence.mockImplementation(({ body }) =>
      success({ id: 'recurrence', ...body }, 201),
    );
    renderPage();

    await chooseAction(/^Confirmer/);
    const auto = screen.getByRole('checkbox', {
      name: 'Créer automatiquement les transactions',
    }) as HTMLInputElement;
    expect(auto.checked).toBe(false);
    expect(auto.getAttribute('aria-describedby')).toBeTruthy();
    expect(
      screen.getByText(
        'Seul le mois en cours est concerné : chaque échéance devient une transaction en attente, comptabilisée à sa date.',
      ),
    ).toBeTruthy();

    fireEvent.click(auto);
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: ' Abonnement ' } });
    fireEvent.change(screen.getByLabelText('Moyen de paiement'), {
      target: { value: 'CARD' },
    });
    fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.confirmRecurrence).toHaveBeenCalledOnce());
    expect(api.confirmRecurrence.mock.calls[0]?.[0].body).toMatchObject({
      autoCreate: true,
      categoryId: null,
      note: 'Abonnement',
      paymentMethod: 'CARD',
    });
  });

  it('sends autoCreate off and the default direct debit when nothing is touched', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() =>
      success({ items: [candidate], partial: false }),
    );
    api.listRecurrences.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 100, total: 0 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.confirmRecurrence.mockImplementation(({ body }) =>
      success({ id: 'recurrence', ...body }, 201),
    );
    renderPage();

    await chooseAction(/^Confirmer/);
    fireEvent.change(screen.getByLabelText('Jour de période'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.confirmRecurrence).toHaveBeenCalledOnce());
    expect(api.confirmRecurrence.mock.calls[0]?.[0].body).toMatchObject({
      autoCreate: false,
      categoryId: null,
      note: null,
      paymentMethod: 'DIRECT_DEBIT',
    });
  });

  it('prefills the automatic creation, note and payment method when editing and sends them', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(({ query }) =>
      query.includeArchived
        ? success({ items: [], page: 1, pageSize: 100, total: 0 })
        : success({ items: [autoRecurrence], page: 1, pageSize: 100, total: 1 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.updateRecurrence.mockImplementation(({ body }) => success({ ...autoRecurrence, ...body }));
    renderPage();

    await chooseAction(/^Modifier/);
    expect(
      (
        screen.getByRole('checkbox', {
          name: 'Créer automatiquement les transactions',
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(screen.getByText('Champs avancés').closest('details')?.open).toBe(true);
    expect((screen.getByLabelText('Note') as HTMLInputElement).value).toBe('Loyer appartement');
    expect((screen.getByLabelText('Moyen de paiement') as HTMLSelectElement).value).toBe(
      'DIRECT_DEBIT',
    );
    expect((screen.getByLabelText('Première échéance') as HTMLInputElement).value).toBe(
      autoRecurrence.nextExpectedOn,
    );
    expect(((await screen.findByLabelText('Catégorie')) as HTMLInputElement).value).toBe(
      'Logement',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.updateRecurrence).toHaveBeenCalledOnce());
    expect(api.updateRecurrence.mock.calls[0]?.[0].body).toMatchObject({
      firstExpectedOn: autoRecurrence.nextExpectedOn,
      autoCreate: true,
      categoryId: housing.id,
      note: 'Loyer appartement',
      paymentMethod: 'DIRECT_DEBIT',
      version: autoRecurrence.version,
    });
  });

  it('clears a category that no longer matches the amount direction', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(({ query }) =>
      query.includeArchived
        ? success({ items: [], page: 1, pageSize: 100, total: 0 })
        : success({ items: [autoRecurrence], page: 1, pageSize: 100, total: 1 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.updateRecurrence.mockImplementation(({ body }) => success({ ...autoRecurrence, ...body }));
    renderPage();

    await chooseAction(/^Modifier/);
    expect(((await screen.findByLabelText('Catégorie')) as HTMLInputElement).value).toBe(
      'Logement',
    );
    fireEvent.change(screen.getByLabelText('Nature'), { target: { value: 'INFLOW' } });
    await waitFor(() =>
      expect((screen.getByLabelText('Catégorie') as HTMLInputElement).value).toBe(''),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.updateRecurrence).toHaveBeenCalledOnce());
    expect(api.updateRecurrence.mock.calls[0]?.[0].body.categoryId).toBeNull();
  });

  it('shows the automatic icon and the category glyph on an automatic recurrence only', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(({ query }) =>
      query.includeArchived
        ? success({ items: [], page: 1, pageSize: 100, total: 0 })
        : success({
            items: [autoRecurrence, { ...archivedRecurrence, id: 'plain', archivedAt: null }],
            page: 1,
            pageSize: 100,
            total: 2,
          }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    expect(await screen.findAllByRole('img', { name: 'Automatique' })).toHaveLength(1);
    expect(await screen.findByRole('img', { name: 'Logement' })).toBeTruthy();
  });

  it('invalidates the ledger families after saving an automatic recurrence', async () => {
    api.detectRecurrenceCandidates.mockImplementation(() => success({ items: [], partial: false }));
    api.listRecurrences.mockImplementation(({ query }) =>
      query.includeArchived
        ? success({ items: [], page: 1, pageSize: 100, total: 0 })
        : success({ items: [autoRecurrence], page: 1, pageSize: 100, total: 1 }),
    );
    api.listAccounts.mockImplementation(() =>
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.updateRecurrence.mockImplementation(({ body }) => success({ ...autoRecurrence, ...body }));
    const { queryClient } = renderPage();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await chooseAction(/^Modifier/);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.updateRecurrence).toHaveBeenCalledOnce());
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['transactions'] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['net-worth'] });
  });

  describe('failed row actions', () => {
    const followed = { ...archivedRecurrence, archivedAt: null };
    function refused(status: number, type: string) {
      return Promise.resolve({
        data: undefined,
        error: { status, type },
        response: new Response('{}', { status }),
      });
    }
    function answer(candidates: RecurrenceCandidate[], items: Recurrence[]) {
      api.detectRecurrenceCandidates.mockImplementation(() =>
        success({ items: candidates, partial: false }),
      );
      api.listRecurrences.mockImplementation(() =>
        success({ items, page: 1, pageSize: 100, total: items.length }),
      );
      api.listAccounts.mockImplementation(() =>
        success({ items: [account], page: 1, pageSize: 100, total: 1 }),
      );
    }
    const alertText = async () => (await screen.findByRole('alert')).textContent;
    const cleared = () => waitFor(() => expect(screen.queryByRole('alert')).toBeNull());

    it('announces a stale archive and clears it once a retry succeeds', async () => {
      answer([], [followed]);
      api.archiveRecurrence
        .mockImplementationOnce(() => refused(409, '/problems/stale-version'))
        .mockImplementation(() => success(followed));
      renderPage();

      await chooseAction(/^Archiver/);
      expect(await alertText()).toBe(
        'La récurrence a été modifiée par une autre requête. Rechargez-la puis réessayez.',
      );
      await chooseAction(/^Archiver/);
      await cleared();
    });

    it('announces a restore of a missing recurrence', async () => {
      answer([], []);
      api.listRecurrences.mockImplementation(({ query }) => {
        const items = query.includeArchived ? [archivedRecurrence] : [];
        return success({ items, page: 1, pageSize: 100, total: items.length });
      });
      api.restoreRecurrence.mockImplementation(() =>
        refused(404, '/problems/recurrences.not_found'),
      );
      renderPage();
      await waitFor(() => expect(screen.queryByTestId('recurrences-skeleton')).toBeNull());

      fireEvent.click(
        await screen.findByRole('button', { name: 'Voir les récurrences archivées' }),
      );
      await chooseAction(/^Restaurer/);
      expect(await alertText()).toBe('Cette récurrence n’existe plus.');
    });

    it('announces a dismissal lost on the network', async () => {
      answer([candidate], []);
      api.dismissRecurrenceCandidate.mockRejectedValue(new TypeError('offline'));
      renderPage();

      await chooseAction(/^Masquer/);
      expect(await alertText()).toBe('La proposition n’a pas pu être masquée.');
    });

    it('announces a failed undo and clears it once a retry succeeds', async () => {
      answer([candidate], []);
      api.dismissRecurrenceCandidate.mockImplementation(() => success({}));
      api.restoreRecurrenceCandidate
        .mockRejectedValueOnce(new TypeError('offline'))
        .mockImplementation(() => success({}));
      renderPage();

      await chooseAction(/^Masquer/);
      const undo = await screen.findByRole('button', { name: 'Annuler le masquage' });
      fireEvent.click(undo);
      expect(await alertText()).toBe('La proposition n’a pas pu être rétablie.');
      fireEvent.click(undo);
      await cleared();
    });
  });
});
