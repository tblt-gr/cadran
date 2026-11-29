import type { Product, ProductModel } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ProductModelsPage } from './ProductModelsPage';

const api = vi.hoisted(() => ({
  addProductModelRule: vi.fn(),
  archiveProductModel: vi.fn(),
  createProductModel: vi.fn(),
  createProductModelFromProduct: vi.fn(),
  duplicateProductModel: vi.fn(),
  listProductModels: vi.fn(),
  listProducts: vi.fn(),
}));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const model: ProductModel = {
  id: '00000000-0000-7000-8000-0000000000a1',
  name: 'Livret Banque X',
  family: 'SAVINGS',
  nature: 'ASSET',
  wrapperKind: 'NONE',
  yieldKind: 'CONTRACTUAL_FIXED',
  yieldGuaranteed: true,
  ceilingBasis: 'NONE',
  defaultGroupCode: 'SAVINGS',
  valuationMode: 'TRANSACTIONS',
  capabilities: ['SUPPORTS_BALANCE', 'SUPPORTS_TRANSACTIONS', 'SUPPORTS_INTEREST'],
  origin: 'DECLARED',
  basedOnProductCode: null,
  basedOnModelId: null,
  rules: [],
  editable: true,
  version: 1,
  createdAt: '2026-09-01T12:00:00Z',
  updatedAt: '2026-09-01T12:00:00Z',
  archivedAt: null,
};

const livretA: Product = {
  code: 'FR_LIVRET_A',
  displayName: 'Livret A',
  jurisdiction: 'FR',
  accountKind: 'SAVINGS',
  wrapperKind: 'REGULATED_SAVINGS',
  yieldKind: 'REGULATED_RATE',
  yieldGuaranteed: true,
  ceilingBasis: 'BALANCE_EXCLUDING_INTEREST',
  defaultGroupCode: 'LIQUIDITY_SAVINGS',
  capabilities: ['SUPPORTS_BALANCE', 'SUPPORTS_TRANSACTIONS', 'SUPPORTS_INTEREST'],
  catalogVersion: 1,
  archivedAt: null,
  asOf: '2026-09-04',
  rules: [],
  unavailableRuleKinds: [],
};

/** A product valued by dated statements: it records no movement at all. */
const lifeInsurance: Product = {
  ...livretA,
  code: 'FR_ASSURANCE_VIE',
  displayName: 'Assurance-vie',
  accountKind: 'INSURANCE_CONTRACT',
  wrapperKind: 'LIFE_INSURANCE',
  yieldKind: 'CONTRACTUAL_VARIABLE',
  ceilingBasis: 'NONE',
  defaultGroupCode: 'INVESTMENTS_LIFE_INSURANCE',
  capabilities: ['SUPPORTS_BALANCE'],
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

function failure(status: number) {
  return Promise.resolve({
    data: undefined,
    response: new Response('{}', { status, headers: { 'X-List-Revision': 'a'.repeat(64) } }),
  });
}

/** An RFC 9457 refusal, whose `type` is what the page branches on. */
function problem(status: number, type: string) {
  const body = { type, title: 'Conflit', status, detail: 'Conflit' };

  return Promise.resolve({
    data: undefined,
    error: body,
    response: new Response(JSON.stringify(body), {
      status,
      headers: { 'X-List-Revision': 'a'.repeat(64) },
    }),
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <ProductModelsPage />
      </QueryClientProvider>,
    ),
    queryClient,
  };
}

async function openModelActions(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Actions du modèle ${name}` }));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ProductModelsPage', () => {
  it('describes a model by hand and records no period with it', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 50, total: 0 }),
    );
    api.listProducts.mockImplementation(() =>
      success({ items: [livretA], page: 1, pageSize: 100, total: 1 }),
    );
    api.createProductModel.mockImplementation(({ body }) => success({ ...model, ...body }, 201));
    const { container } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Créer le premier modèle' }));
    // One dialog: it starts from a catalogue product, and offers to describe the model by hand.
    expect(screen.getByRole('dialog', { name: 'Partir d’un produit du catalogue' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Créer son modèle' }));
    expect(screen.getByRole('dialog', { name: 'Nouveau modèle de produit' })).toBeTruthy();
    expect(screen.getByText('Création')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Nom du modèle'), {
      target: { value: 'Livret Banque X' },
    });
    fireEvent.change(screen.getByLabelText('Rendement'), {
      target: { value: 'CONTRACTUAL_FIXED' },
    });
    expect(await screen.findByRole('option', { name: 'Épargne liquide' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Groupe patrimonial par défaut'), {
      target: { value: 'LIQUIDITY_SAVINGS' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Intérêts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer le modèle' }));

    await waitFor(() => expect(api.createProductModel).toHaveBeenCalledOnce());
    const body = api.createProductModel.mock.calls[0]?.[0].body;
    expect(body).toMatchObject({
      name: 'Livret Banque X',
      family: 'SAVINGS',
      wrapperKind: 'NONE',
      yieldKind: 'CONTRACTUAL_FIXED',
      defaultGroupCode: 'LIQUIDITY_SAVINGS',
      valuationMode: 'TRANSACTIONS',
      rules: [],
    });
    // The valuation mode's capability is kept on whatever the user toggled.
    expect(body.capabilities).toEqual(
      expect.arrayContaining(['SUPPORTS_TRANSACTIONS', 'SUPPORTS_INTEREST']),
    );
    const toast = await screen.findByText('Le modèle a été enregistré.');
    expect(toast.closest('[role="status"]')).toBeTruthy();
    expect(container.contains(toast)).toBe(false);
  });

  it('records a tiered rate period as canonical decimal strings with its mode', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [model], page: 1, pageSize: 50, total: 1 }),
    );
    api.addProductModelRule.mockImplementation(({ body }) =>
      success({ ...model, version: 2, rules: [{ id: 'r1', ...body }] }),
    );
    renderPage();

    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', {
        name: 'Ajouter une période au modèle Livret Banque X',
      }),
    );
    fireEvent.change(screen.getByLabelText('Nature de la règle'), {
      target: { value: 'ANNUAL_RATE' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Barème par tranches' }));

    fireEvent.change(screen.getByLabelText('Borne basse de la tranche 1'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('Borne haute de la tranche 1'), {
      target: { value: '10000' },
    });
    fireEvent.change(screen.getByLabelText('Taux de la tranche 1'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Borne basse de la tranche 2'), {
      target: { value: '10000' },
    });
    fireEvent.change(screen.getByLabelText('Taux de la tranche 2'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Date de début'), { target: { value: '2026-01-01' } });

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la période' }));

    await waitFor(() => expect(api.addProductModelRule).toHaveBeenCalledOnce());
    const call = api.addProductModelRule.mock.calls[0]?.[0];
    expect(call.path).toEqual({ id: model.id });
    expect(call.body).toEqual({
      kind: 'ANNUAL_RATE',
      amount: null,
      amountAssetCode: null,
      text: null,
      rateApplication: 'MARGINAL',
      brackets: [
        { lowerBound: '0', upperBound: '10000', percentage: '4' },
        { lowerBound: '10000', upperBound: null, percentage: '2' },
      ],
      validFrom: '2026-01-01',
      validTo: null,
      version: 1,
    });
  });

  it('starts a model from a catalogue product, sending only its code', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 50, total: 0 }),
    );
    api.listProducts.mockImplementation(() =>
      success({ items: [livretA], page: 1, pageSize: 100, total: 1 }),
    );
    api.createProductModelFromProduct.mockImplementation(({ body }) =>
      success({ ...model, origin: 'SYSTEM_PRODUCT', basedOnProductCode: body.productCode }, 201),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Nouveau modèle' }));
    expect(
      await screen.findByRole('dialog', { name: 'Partir d’un produit du catalogue' }),
    ).toBeTruthy();

    fireEvent.change(await screen.findByLabelText('Nom du modèle'), {
      target: { value: 'Livret A Banque X' },
    });
    fireEvent.change(screen.getByLabelText('Produit du catalogue'), {
      target: { value: 'FR_LIVRET_A' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Créer le modèle' }));

    await waitFor(() => expect(api.createProductModelFromProduct).toHaveBeenCalledOnce());
    expect(api.createProductModelFromProduct.mock.calls[0]?.[0].body).toEqual({
      name: 'Livret A Banque X',
      productCode: 'FR_LIVRET_A',
      valuationMode: 'TRANSACTIONS',
    });
  });

  it('starts on a valuation mode the chosen product can feed', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 50, total: 0 }),
    );
    api.listProducts.mockImplementation(() =>
      success({ items: [lifeInsurance], page: 1, pageSize: 100, total: 1 }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Nouveau modèle' }));
    fireEvent.change(await screen.findByLabelText('Produit du catalogue'), {
      target: { value: 'FR_ASSURANCE_VIE' },
    });

    // The product records no movement, so the field cannot rest on the mode
    // that reads them: it would show a disabled option as its own value and
    // submit a model the server refuses.
    const mode = screen.getByLabelText('Mode de valorisation');
    expect((mode as HTMLSelectElement).value).toBe('SNAPSHOTS');
    expect(
      (screen.getByRole('option', { name: 'Mouvements enregistrés' }) as HTMLOptionElement)
        .disabled,
    ).toBe(true);
  });

  it('duplicates a model by name and archives one through a confirmation', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [model], page: 1, pageSize: 50, total: 1 }),
    );
    api.duplicateProductModel.mockImplementation(({ body }) =>
      success({ ...model, id: 'copy', name: body.name, origin: 'WORKSPACE_MODEL' }, 201),
    );
    api.archiveProductModel.mockImplementation(() =>
      success({ ...model, editable: false, archivedAt: '2026-09-04T00:00:00Z', version: 2 }),
    );
    renderPage();

    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Dupliquer le modèle Livret Banque X' }),
    );
    const nameField = screen.getByLabelText('Nom de la copie') as HTMLInputElement;
    expect(nameField.value).toBe('Livret Banque X (copie)');
    fireEvent.click(screen.getByRole('button', { name: 'Dupliquer' }));
    await waitFor(() => expect(api.duplicateProductModel).toHaveBeenCalledOnce());
    expect(api.duplicateProductModel.mock.calls[0]?.[0].body).toEqual({
      name: 'Livret Banque X (copie)',
    });

    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Archiver le modèle Livret Banque X' }),
    );
    expect(screen.getByRole('dialog', { name: 'Archiver le modèle' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('dialog', { name: 'Archiver le modèle' })).toBeNull();
    expect(api.archiveProductModel).not.toHaveBeenCalled();
    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Archiver le modèle Livret Banque X' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Archiver' }));
    await waitFor(() => expect(api.archiveProductModel).toHaveBeenCalledOnce());
    expect(api.archiveProductModel.mock.calls[0]?.[0].body).toEqual({ version: 1 });
    expect(await screen.findByText('Le modèle a été archivé.')).toBeTruthy();
  });

  it('separates a taken name from a stale version and shows the unauthorized state', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [model], page: 1, pageSize: 50, total: 1 }),
    );
    api.duplicateProductModel.mockImplementation(() =>
      problem(409, '/problems/product-model-name-taken'),
    );
    renderPage();

    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Dupliquer le modèle Livret Banque X' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dupliquer' }));
    expect(
      await screen.findByText(
        'Un modèle actif de cet espace porte déjà ce nom. Choisissez-en un autre.',
      ),
    ).toBeTruthy();

    cleanup();
    vi.clearAllMocks();
    api.listProductModels.mockImplementation(() =>
      success({ items: [model], page: 1, pageSize: 50, total: 1 }),
    );
    api.archiveProductModel.mockImplementation(() => problem(409, '/problems/stale-version'));
    renderPage();
    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Archiver le modèle Livret Banque X' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Archiver' }));
    expect(
      await screen.findByText(
        'Ce modèle a été modifié ailleurs entre-temps. La liste vient d’être rechargée : rouvrez le modèle puis réappliquez votre modification.',
      ),
    ).toBeTruthy();

    cleanup();
    api.listProductModels.mockImplementation(() => failure(401));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Session expirée' })).toBeTruthy();
  });

  it('keeps an archived model readable while refusing to change it', async () => {
    const archived: ProductModel = {
      ...model,
      id: '00000000-0000-7000-8000-0000000000a2',
      name: 'Livret retiré',
      editable: false,
      archivedAt: '2026-09-04T00:00:00Z',
      version: 3,
      rules: [
        {
          id: 'rule-1',
          kind: 'BALANCE_CEILING',
          valueType: 'AMOUNT',
          amount: { value: '30000', assetCode: 'EUR' },
          text: null,
          rateApplication: null,
          brackets: [],
          validFrom: '2026-01-01',
          validTo: null,
        },
      ],
    };
    api.listProductModels.mockImplementation(() =>
      success({ items: [archived], page: 1, pageSize: 50, total: 1 }),
    );
    renderPage();

    await openModelActions('Livret retiré');
    const inspect = await screen.findByRole('menuitem', {
      name: 'Voir les périodes du modèle Livret retiré',
    });
    expect(
      (
        screen.getByRole('menuitem', {
          name: 'Ajouter une période au modèle Livret retiré',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect((inspect as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(inspect);

    expect(screen.getByRole('dialog', { name: 'Périodes de « Livret retiré »' })).toBeTruthy();
    expect(screen.getByText('Plafond de solde')).toBeTruthy();
    expect(screen.getByText(/30\s?000/)).toBeTruthy();
  });

  it('replaces its one named cold-load skeleton and keeps models during a refetch', async () => {
    let resolveModels: ((value: unknown) => void) | undefined;
    api.listProductModels.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveModels = resolve;
        }),
    );
    const { queryClient } = renderPage();
    expect(screen.getByTestId('product-models-skeleton')).toBeTruthy();
    expect(
      screen.getByTestId('product-models-skeleton').querySelectorAll('[role="status"]'),
    ).toHaveLength(1);
    resolveModels?.(await success({ items: [model], page: 1, pageSize: 20, total: 1 }));
    expect(await screen.findByText(model.name)).toBeTruthy();
    expect(screen.queryByTestId('product-models-skeleton')).toBeNull();

    api.listProductModels.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['product-models'] });
    await waitFor(() => expect(api.listProductModels).toHaveBeenCalledTimes(2));
    expect(screen.getByText(model.name)).toBeTruthy();
    expect(screen.queryByTestId('product-models-skeleton')).toBeNull();
  });

  it('replaces the models skeleton with an error state after a failed cold read', async () => {
    api.listProductModels.mockImplementation(() => failure(500));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Modèles indisponibles' })).toBeTruthy();
    expect(screen.queryByTestId('product-models-skeleton')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(api.listProductModels).toHaveBeenCalledTimes(2);
  });

  it('keeps a locale-formatted rate on the field instead of sending it', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [model], page: 1, pageSize: 50, total: 1 }),
    );
    renderPage();

    await openModelActions('Livret Banque X');
    fireEvent.click(
      await screen.findByRole('menuitem', {
        name: 'Ajouter une période au modèle Livret Banque X',
      }),
    );
    fireEvent.change(screen.getByLabelText('Nature de la règle'), {
      target: { value: 'ANNUAL_RATE' },
    });
    fireEvent.change(screen.getByLabelText('Taux (%)'), { target: { value: '4,5' } });
    fireEvent.change(screen.getByLabelText('Date de début'), { target: { value: '2026-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la période' }));

    expect(api.addProductModelRule).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'Saisissez des bornes et des taux décimaux, par exemple 0, 10000 et 4. N’utilisez ni virgule, ni zéro en tête.',
      ),
    ).toBeTruthy();
  });

  it('reveals archived models through the filters modal', async () => {
    api.listProductModels.mockImplementation(() =>
      success({ items: [model], page: 1, pageSize: 50, total: 1 }),
    );

    renderPage();
    await screen.findByRole('button', { name: 'Filtres des modèles' });
    fireEvent.click(screen.getByRole('button', { name: 'Filtres des modèles' }));
    fireEvent.click(screen.getByLabelText('Afficher les modèles archivés'));

    await waitFor(() =>
      expect(api.listProductModels).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: expect.objectContaining({ includeArchived: true }) }),
      ),
    );
    expect(screen.getByTestId('product-model-filters-count').textContent).toBe('1');
  });
});

it('appends models and restarts archived filtering at the first page', async () => {
  const next = { ...model, id: 'next', name: 'Modèle suivant' };
  api.listProductModels.mockImplementation(({ query }) =>
    success({
      items: query.page === 2 ? [next] : [model],
      page: query.page,
      pageSize: 50,
      total: 51,
    }),
  );
  renderPage();
  await screen.findByText(model.name);
  fireEvent.click(screen.getByRole('button', { name: 'Afficher plus' }));
  await screen.findByText(next.name);
  expect(screen.getByText(model.name)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Filtres des modèles' }));
  fireEvent.click(screen.getByRole('checkbox', { name: /archivés/i }));
  await waitFor(() =>
    expect(api.listProductModels).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ includeArchived: true, page: 1 }),
        headers: { 'X-List-Revision': 'start' },
      }),
    ),
  );
  expect(screen.queryByText(next.name)).toBeNull();
});
