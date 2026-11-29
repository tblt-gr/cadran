import type { Category } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryPage } from './CategoryPage';

const api = vi.hoisted(() => ({
  archiveCategory: vi.fn(),
  createCategory: vi.fn(),
  listCategories: vi.fn(),
  previewCategoryImpact: vi.fn(),
  updateCategory: vi.fn(),
}));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const category: Category = {
  id: '00000000-0000-7000-8000-0000000000c1',
  type: 'EXPENSE',
  label: 'Restaurants',
  parentId: null,
  parentLabel: null,
  icon: 'utensils',
  color: '#AABBCC',
  effectiveColor: '#AABBCC',
  effectiveIcon: 'utensils',
  defaultAnalyticAxes: ['DISCRETIONARY', 'VARIABLE'],
  budgetIncluded: true,
  sortOrder: 10,
  depth: 1,
  version: 1,
  used: false,
  typeEditable: true,
  typeEditReason: null,
  canAcceptChildren: true,
  archivedAt: null,
  replacement: null,
};

function success<T>(data: T, status = 200) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status }) });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <CategoryPage />
      </QueryClientProvider>,
    ),
    queryClient,
  };
}

describe('CategoryPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('replaces its one named cold-load skeleton and keeps categories during a refetch', async () => {
    let resolveCategories: ((value: unknown) => void) | undefined;
    api.listCategories.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCategories = resolve;
        }),
    );
    const { queryClient } = renderPage();

    expect(screen.getByTestId('category-page-skeleton')).toBeTruthy();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    resolveCategories?.({
      data: { items: [category], page: 1, pageSize: 50, total: 1 },
      response: new Response('{}', { status: 200 }),
    });
    expect(await screen.findByText(category.label)).toBeTruthy();
    expect(screen.queryByTestId('category-page-skeleton')).toBeNull();

    api.listCategories.mockImplementation(() => new Promise(() => undefined));
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
    await waitFor(() => expect(api.listCategories).toHaveBeenCalledTimes(2));
    expect(screen.getByText(category.label)).toBeTruthy();
    expect(screen.queryByTestId('category-page-skeleton')).toBeNull();
  });

  it('covers the empty state and creates a bounded category', async () => {
    api.listCategories.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 50, total: 0 }),
    );
    api.createCategory.mockImplementation(({ body }) => success({ ...category, ...body }, 201));
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Aucune catégorie' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la première catégorie' }));
    expect(screen.getByRole('dialog', { name: 'Nouvelle catégorie' })).toBeTruthy();
    expect(screen.getByText('Création')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Libellé'), { target: { value: 'Restaurants' } });
    fireEvent.click(screen.getByLabelText('Discrétionnaire'));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(api.createCategory).toHaveBeenCalledOnce());
    expect(api.createCategory.mock.calls[0]?.[0].body).toMatchObject({
      type: 'EXPENSE',
      label: 'Restaurants',
      parentId: null,
      defaultAnalyticAxes: ['DISCRETIONARY'],
      budgetIncluded: true,
    });
    const toast = await screen.findByText('La catégorie a été enregistrée.');
    expect(toast.closest('[role="status"]')).toBeTruthy();
    expect(container.contains(toast)).toBe(false);
  });

  it('leaves the create form type field without a dangling description', async () => {
    api.listCategories.mockImplementation(() =>
      success({ items: [], page: 1, pageSize: 50, total: 0 }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Créer la première catégorie' }));

    expect(screen.getByRole('combobox', { name: 'Type' }).getAttribute('aria-describedby')).toBe(
      null,
    );
  });

  it('names the parent from the response even when it sits on another page', async () => {
    api.listCategories.mockImplementation(() =>
      success({
        items: [
          {
            ...category,
            id: '00000000-0000-7000-8000-0000000000c2',
            label: 'Livraison',
            parentId: '00000000-0000-7000-8000-0000000000c1',
            parentLabel: 'Restaurants',
            depth: 2,
          },
        ],
        page: 1,
        pageSize: 50,
        total: 1,
      }),
    );
    renderPage();

    expect(await screen.findByText('Livraison')).toBeTruthy();
    expect(screen.getByText('Sous-catégorie de « Restaurants »')).toBeTruthy();
    expect(screen.queryByText('Parent non affiché')).toBeNull();
  });

  it('loads every page of the workspace so the tree is never cut', async () => {
    const make = (index: number) => ({
      ...category,
      id: `00000000-0000-7000-8000-${String(index).padStart(12, '0')}`,
      label: `Catégorie ${index}`,
    });
    api.listCategories.mockImplementation(({ query }) =>
      success({
        items: query.page === 1 ? Array.from({ length: 100 }, (_, i) => make(i)) : [make(100)],
        page: query.page,
        pageSize: 100,
        total: 101,
      }),
    );
    renderPage();

    expect(await screen.findByText('Catégorie 100')).toBeTruthy();
    expect(api.listCategories).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('navigation', { name: 'Pagination des catégories' })).toBeNull();
  });

  it('shows an error instead of a silently truncated tree', async () => {
    api.listCategories.mockImplementation(({ query }) =>
      success({
        items: query.page <= 5 ? [{ ...category, id: `id-${query.page}` }] : [],
        page: query.page,
        pageSize: 100,
        total: 700,
      }),
    );
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Catégories indisponibles' })).toBeTruthy();
    expect(screen.getByText(/plus de catégories que l’arbre/)).toBeTruthy();
  });

  it('keeps the tree mounted and expanded while archived categories load', async () => {
    const child = {
      ...category,
      id: '00000000-0000-7000-8000-0000000000c2',
      label: 'Livraison',
      parentId: category.id,
      depth: 2,
    };
    api.listCategories.mockImplementation(({ query }) =>
      query.includeArchived
        ? new Promise(() => undefined)
        : success({ items: [category, child], page: 1, pageSize: 100, total: 2 }),
    );
    renderPage();

    await screen.findByText('Restaurants');
    fireEvent.click(screen.getByRole('button', { name: /sous-catégories de « Restaurants »/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Voir les catégories archivées' }));

    await waitFor(() => expect(api.listCategories).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Livraison')).toBeTruthy();
    expect(screen.queryByTestId('category-page-skeleton')).toBeNull();
  });

  it('nests a child under its parent and shows an inherited color', async () => {
    const child = {
      ...category,
      id: '00000000-0000-7000-8000-0000000000c2',
      label: 'Livraison',
      parentId: category.id,
      parentLabel: 'Restaurants',
      color: null,
      effectiveColor: '#AABBCC',
      depth: 2,
    };
    api.listCategories.mockImplementation(() =>
      success({ items: [category, child], page: 1, pageSize: 100, total: 2 }),
    );
    renderPage();

    await screen.findByText('Restaurants');
    expect(screen.queryByText('Livraison')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /sous-catégories de « Restaurants »/ }));
    expect(
      screen
        .getByText('Livraison')
        .parentElement?.querySelector('[data-icon]')
        ?.getAttribute('data-color'),
    ).toBe('#AABBCC');
  });

  it('renders labels as text and keeps archived categories read-only', async () => {
    const crafted = {
      ...category,
      label: '<img src=x onerror=alert(1)>',
      archivedAt: '2026-09-01T12:00:00+00:00',
    };
    api.listCategories.mockImplementation(({ query }) =>
      success({
        items: query.includeArchived ? [crafted] : [],
        page: 1,
        pageSize: 50,
        total: query.includeArchived ? 1 : 0,
      }),
    );
    renderPage();

    await screen.findByRole('heading', { name: 'Aucune catégorie' });
    fireEvent.click(screen.getByRole('button', { name: 'Voir les catégories archivées' }));

    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText('Archivée')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Actions de la catégorie « <img src=x onerror=alert(1)> »',
      }),
    );
    expect(screen.getByRole('menuitem', { name: /^Modifier/ }).hasAttribute('disabled')).toBe(true);
  });

  it('shows an explicit unauthorized state', async () => {
    api.listCategories.mockResolvedValue({
      error: { status: 401 },
      response: new Response('{}', { status: 401 }),
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Session expirée' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
  });

  it('hides a merged source and names where a replaced category sends its history', async () => {
    api.listCategories.mockImplementation(() =>
      success({
        items: [
          {
            ...category,
            archivedAt: '2026-09-01T12:00:00+00:00',
            replacement: {
              kind: 'MERGE',
              targetId: '00000000-0000-7000-8000-0000000000c2',
              targetLabel: 'Sorties',
              effectiveFrom: null,
            },
          },
          {
            ...category,
            id: '00000000-0000-7000-8000-0000000000c3',
            label: 'Transports',
            replacement: {
              kind: 'REPLACEMENT',
              targetId: '00000000-0000-7000-8000-0000000000c4',
              targetLabel: 'Mobilité',
              effectiveFrom: '2026-10-01',
            },
          },
        ],
        page: 1,
        pageSize: 50,
        total: 2,
      }),
    );
    renderPage();

    expect(await screen.findByText('Transports')).toBeTruthy();
    expect(screen.queryByText('Fusionnée dans « Sorties »')).toBeNull();
    expect(screen.getByText(/Remplacée par « Mobilité » à partir du/)).toBeTruthy();
  });

  it('archives a category only after an explicit confirmation of its impact', async () => {
    api.listCategories.mockImplementation(() =>
      success({ items: [category], page: 1, pageSize: 50, total: 1 }),
    );
    api.previewCategoryImpact.mockImplementation(() =>
      success({
        operation: 'ARCHIVE',
        categoryId: category.id,
        targetId: null,
        targetLabel: null,
        effectiveFrom: null,
        descendantCount: 0,
        archivedDescendantCount: 0,
        reparentedChildCount: 0,
        resultingDepth: 1,
        maximumDepth: 8,
        archivesSource: true,
        redirectsHistory: false,
        allowed: true,
        blockers: [],
        affectedClassifications: 0,
        affectedClassificationsReason: null,
      }),
    );
    api.archiveCategory.mockImplementation(() =>
      success({ ...category, archivedAt: '2026-09-05T12:00:00+00:00', version: 2 }),
    );
    renderPage();

    await screen.findByText('Restaurants');
    fireEvent.click(
      screen.getByRole('button', { name: 'Actions de la catégorie « Restaurants »' }),
    );
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Archiver la catégorie « Restaurants »' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Archiver la catégorie' });
    expect(api.archiveCategory).not.toHaveBeenCalled();

    const confirm = within(dialog).getByRole('button', { name: 'Archiver' });
    await waitFor(() => expect(confirm.hasAttribute('disabled')).toBe(false));
    fireEvent.click(confirm);

    await waitFor(() => expect(api.archiveCategory).toHaveBeenCalledOnce());
    expect(api.archiveCategory.mock.calls[0]?.[0]).toMatchObject({
      body: { version: category.version },
      path: { id: category.id },
    });
    expect(await screen.findByText('L’opération a été appliquée.')).toBeTruthy();
  });

  it('explains a backend type-edit restriction', async () => {
    api.listCategories.mockImplementation(() =>
      success({
        items: [{ ...category, typeEditable: false, typeEditReason: 'HAS_CHILDREN' }],
        page: 1,
        pageSize: 50,
        total: 1,
      }),
    );
    renderPage();

    await screen.findByText('Restaurants');
    fireEvent.click(
      screen.getByRole('button', { name: 'Actions de la catégorie « Restaurants »' }),
    );
    fireEvent.click(screen.getByRole('menuitem', { name: /^Modifier/ }));

    expect(screen.getByRole('combobox', { name: 'Type' }).hasAttribute('disabled')).toBe(true);
    expect(
      screen.getByText('Le type est verrouillé car cette catégorie possède des sous-catégories.'),
    ).toBeTruthy();
  });
});
