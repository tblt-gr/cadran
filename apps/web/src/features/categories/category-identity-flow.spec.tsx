import { datedListLoaded } from '@/components/ui/dated-list/datedListLoaded';
import type { Category, Transaction } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryPicker } from '@/features/categories/category-picker/CategoryPicker';
import { TransactionDayList } from '@/features/transactions/transaction-list/transaction-day-list/TransactionDayList';
import { CategoryPage } from './CategoryPage';

vi.mock('@/features/auth/useWorkspaceToday', () => ({ useWorkspaceToday: () => '2026-11-15' }));

const api = vi.hoisted(() => ({ listCategories: vi.fn(), updateCategory: vi.fn() }));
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
  color: '#486DF0',
  effectiveColor: '#486DF0',
  effectiveIcon: 'utensils',
  defaultAnalyticAxes: [],
  budgetIncluded: true,
  sortOrder: 0,
  depth: 1,
  version: 1,
  used: false,
  typeEditable: true,
  typeEditReason: null,
  canAcceptChildren: true,
  archivedAt: null,
  replacement: null,
};

const transaction: Transaction = {
  id: '00000000-0000-7000-8000-0000000000d1',
  accountId: '00000000-0000-7000-8000-0000000000a1',
  amount: { value: '-12.50', assetCode: 'EUR' },
  originalAmount: null,
  exchangeRate: null,
  authorizedOn: null,
  mcc: null,
  maskedCard: null,
  bankReference: null,
  createdAt: '2026-09-01T12:00:00+02:00',
  updatedAt: '2026-09-01T12:00:00+02:00',
  voidedAt: null,
  transferId: null,
  refundOriginalId: null,
  refundOriginalLabel: null,
  refundedAmount: null,
  reviewReason: null,
  autoBook: false,
  reconciliationCandidateIds: [],
  reconciledIntoId: null,
  nature: 'EXPENSE',
  state: 'BOOKED',
  source: 'MANUAL',
  sourceRef: null,
  bookedOn: '2026-09-01',
  rawLabel: 'Déjeuner',
  userLabel: null,
  displayLabel: 'Déjeuner',
  counterparty: null,
  note: null,
  valueOn: null,
  paymentMethod: null,
  splits: [
    {
      id: '00000000-0000-7000-8000-0000000000e1',
      categoryId: category.id,
      categoryLabel: category.label,
      categoryIcon: category.icon,
      categoryColor: category.color,
      amount: { value: '-12.50', assetCode: 'EUR' },
      analyticAxes: [],
      note: null,
      categorizationOrigin: 'MANUAL',
      categorizationRuleId: null,
    },
  ],
  version: 1,
};

function rows(transactions: Transaction[]) {
  return (
    <TransactionDayList
      accounts={[]}
      label="Transactions de l’espace"
      transactions={transactions}
    />
  );
}

function success<T>(data: T) {
  return Promise.resolve({ data, response: new Response('{}') });
}

describe('category identity flow', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('refreshes list, combobox selection/options and transaction cells from a successful category edit', async () => {
    let current = category;
    api.listCategories.mockImplementation(() =>
      success({ items: [current], page: 1, pageSize: 50, total: 1 }),
    );
    api.updateCategory.mockImplementation(({ body }) => {
      current = {
        ...category,
        ...body,
        effectiveColor: body.color ?? null,
        effectiveIcon: body.icon ?? null,
        version: 2,
      };
      return success(current);
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    // Stands for a transactions page already in cache, which is what a category
    // edit has to reach.
    client.setQueryData(['transactions', {}], { items: [transaction], total: 1 });
    render(
      <QueryClientProvider client={client}>
        <CategoryPage />
        <CategoryPicker
          label="Catégorie choisie"
          onChange={vi.fn()}
          selectedLabel={category.label}
          type="EXPENSE"
          value={category.id}
        />
        {rows([transaction])}
      </QueryClientProvider>,
    );
    await datedListLoaded();

    const selected = screen.getByRole('combobox', { name: 'Catégorie choisie' });
    const row = screen.getByText(/Déjeuner/, { selector: 'button' }).closest('li') as HTMLElement;
    // The swatch sits inside the control, beside the text: the value stays plain
    // editable text.
    await waitFor(() =>
      expect(selected.parentElement?.querySelector('[data-icon="utensils"]')).toBeTruthy(),
    );
    expect(row.querySelector('[data-icon="utensils"]')?.getAttribute('data-color')).toBe('#486DF0');
    fireEvent.focus(selected);
    expect(
      (await screen.findByRole('option', { name: 'Restaurants' })).querySelector(
        '[data-icon="utensils"]',
      ),
    ).toBeTruthy();
    fireEvent.keyDown(selected, { key: 'Escape' });
    fireEvent.click(
      screen.getByRole('button', { name: 'Actions de la catégorie « Restaurants »' }),
    );
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Modifier la catégorie « Restaurants »' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Modifier la catégorie' });
    fireEvent.change(within(dialog).getByLabelText('Libellé'), { target: { value: 'Sorties' } });
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Apparence' }));
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Tasse' }));
    fireEvent.change(within(dialog).getByLabelText('Sélecteur de couleur'), {
      target: { value: '#58B8C0' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect((selected as HTMLInputElement).value).toBe('Sorties'));
    expect(selected.parentElement?.querySelector('[data-icon="coffee"]')).toBeTruthy();
    // Transaction rows carry the identity of their category, so a recoloured
    // category has to take the cached pages with it.
    await waitFor(() =>
      expect(client.getQueryState(['transactions', {}])?.isInvalidated).toBe(true),
    );
    const categoryRow = screen
      .getByRole('button', { name: 'Actions de la catégorie « Sorties »' })
      .closest('li') as HTMLElement;
    expect(categoryRow.querySelector('[data-icon="coffee"]')?.getAttribute('data-color')).toBe(
      '#58B8C0',
    );
    fireEvent.focus(selected);
    expect(
      (await screen.findByRole('option', { name: 'Sorties' })).querySelector(
        '[data-icon="coffee"]',
      ),
    ).toBeTruthy();
  });

  it('keeps the label and draws the accent dot for a category carrying no metadata', async () => {
    const plain: Transaction = {
      ...transaction,
      splits: [{ ...transaction.splits[0], categoryIcon: null, categoryColor: null }],
    };
    render(rows([plain]));
    await datedListLoaded();

    const row = screen.getByText(/Déjeuner/, { selector: 'button' }).closest('li') as HTMLElement;
    const pill = within(row).getByText('Restaurants').parentElement as HTMLElement;

    expect(row.querySelector('[data-icon="none"]')).toBeTruthy();
    expect(pill.querySelector('[data-color-dot] circle')?.getAttribute('fill')).toBe(
      'var(--accent)',
    );
    expect(pill.getAttribute('style')).toBeNull();
  });

  it('shows no identity pill for an uncategorised transaction', async () => {
    render(rows([{ ...transaction, splits: [] }]));
    await datedListLoaded();

    const row = screen.getByText(/Déjeuner/, { selector: 'button' }).closest('li') as HTMLElement;
    expect(within(row).getByText('À catégoriser')).toBeTruthy();
    expect(row.querySelector('[data-icon]')).toBeNull();
  });
});
