import type { Account, Transaction } from '@cadran/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { Modal } from '@/components/ui/modal/Modal';
import { TransactionForm } from '@/features/transactions/transaction-form/TransactionForm';
import { TransferForm } from '@/features/transactions/transfer-editor/TransferForm';
import { setAmountsHidden } from '@/lib/amountPrivacy';
import { createQueryClient } from '@/lib/queryClient';

const api = vi.hoisted(() => ({ suggest: vi.fn(), listCategories: vi.fn() }));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  suggestTransactionLabels: api.suggest,
  listCategories: api.listCategories,
}));
vi.mock('@/features/auth/useWorkspaceTimeZone', () => ({ useWorkspaceTimeZone: () => 'UTC' }));

const current = {
  id: 'current',
  label: 'Compte courant',
  assetCode: 'EUR',
  openedOn: '2026-01-01',
  status: 'ACTIVE',
  isPrimary: true,
} as Account;
const joint = { ...current, id: 'joint', label: 'Compte joint', isPrimary: false } as Account;
const savings = { ...current, id: 'savings', label: 'Livret A', isPrimary: false } as Account;

const rent = {
  kind: 'TRANSACTION',
  label: 'Loyer',
  nature: 'EXPENSE',
  accountId: 'joint',
  categoryId: 'housing',
  categoryLabel: 'Logement',
  categoryColor: '#4F6D7A',
  categoryIcon: 'home',
  counterparty: 'SCI Les Tilleuls',
  amount: { value: '-850.00', assetCode: 'EUR' },
  amountVariation: {
    min: { value: '840.00', assetCode: 'EUR' },
    max: { value: '850.00', assetCode: 'EUR' },
  },
  occurrences: 12,
  lastBookedOn: '2026-11-05',
};
const charges = { ...rent, label: 'Loyer garage', amountVariation: null };
const monthly = {
  kind: 'TRANSFER',
  label: 'Épargne mensuelle',
  sourceAccountId: 'current',
  targetAccountId: 'savings',
  sourceAmount: { value: '200.00', assetCode: 'EUR' },
  targetAmount: null,
  amountVariation: null,
  occurrences: 3,
  lastBookedOn: '2026-11-05',
};

function answers(items: unknown[]) {
  api.suggest.mockResolvedValue({ data: { items }, response: new Response() });
}

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s/g, ' ');

function renderTransaction(props: { onSubmit?: () => void; transaction?: Transaction } = {}) {
  const close = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Modal close={close} intent="create" title="Saisie">
        <TransactionForm
          accounts={[current, joint]}
          onSubmit={props.onSubmit ?? vi.fn()}
          pending={false}
          submitError={null}
          transaction={props.transaction}
        />
      </Modal>
    </QueryClientProvider>,
  );

  return { close };
}

const label = () => screen.getByLabelText<HTMLInputElement>('Libellé', { selector: 'input' });
const type = (value: string) => fireEvent.change(label(), { target: { value } });
const options = () => screen.queryAllByRole('option', { name: /Loyer/ });
const press = (key: string) => fireEvent.keyDown(label(), { key });
const value = (name: RegExp | string) =>
  screen.getByLabelText<HTMLInputElement>(name, { selector: 'input, select' }).value;

async function suggestions(typed = 'loy') {
  type(typed);
  await waitFor(() => expect(options().length).toBeGreaterThan(0));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T10:00:00Z'));
  api.listCategories.mockResolvedValue({ data: { items: [] }, response: new Response() });
  answers([rent, charges]);
});

afterEach(() => {
  cleanup();
  setAmountsHidden(false);
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('LabelSuggestionField on a new transaction', () => {
  it('asks only from two characters, once the typing pauses', async () => {
    renderTransaction();
    type('l');
    await act(() => new Promise((resolve) => setTimeout(resolve, 260)));
    expect(api.suggest).not.toHaveBeenCalled();
    expect(label().getAttribute('aria-expanded')).toBe('false');

    type('lo');
    type('loy');
    expect(api.suggest).not.toHaveBeenCalled();
    await waitFor(() => expect(api.suggest).toHaveBeenCalledTimes(1));
    expect(api.suggest.mock.calls[0]?.[0].query).toEqual({ q: 'loy', kind: 'TRANSACTION' });
  });

  it('shows no mark and no gap without a category', async () => {
    answers([
      { ...rent, categoryId: null, categoryLabel: null, categoryColor: null, categoryIcon: null },
    ]);
    renderTransaction();
    await suggestions();

    for (const option of options()) {
      expect(option.querySelector('strong')!.previousElementSibling).toBeNull();
      expect(option.querySelector('[data-icon]')).toBeNull();
    }
    expect(options()[0]?.getAttribute('aria-label')).not.toContain('Logement');
  });

  it('is a combobox whose options say where the entry went and when', async () => {
    renderTransaction();
    expect(label().getAttribute('role')).toBe('combobox');
    expect(label().getAttribute('aria-autocomplete')).toBe('list');
    await suggestions();

    const list = screen.getByRole('listbox', { name: 'Entrées précédentes' });
    expect(label().getAttribute('aria-expanded')).toBe('true');
    expect(label().getAttribute('aria-controls')).toBe(list.id);
    expect(label().getAttribute('aria-activedescendant')).toBeNull();
    const first = text(options()[0]);
    for (const part of ['Loyer', '-850,00 €', 'Compte joint', '5 nov.', '12x']) {
      expect(first).toContain(part);
    }
    expect(first).not.toContain('Logement');
    const mark = options()[0]!.querySelector('strong')!.previousElementSibling!;
    expect(mark.getAttribute('title')).toBe('Logement');
    expect(mark.querySelector('[data-icon="home"]')).not.toBeNull();
    expect(mark.querySelector('[data-color="#4F6D7A"]')).not.toBeNull();
    expect(mark.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(first).not.toContain('dernière');
    expect(options()[0]?.getAttribute('aria-label')?.replace(/\s/g, ' ')).toBe(
      'Loyer, -850,00 €, Logement, Compte joint, 5 nov., 12x',
    );
    expect(options()[0]?.querySelector('mark')?.textContent).toBe('Loy');
    expect(options()[0]?.querySelector('strong')?.getAttribute('title')).toBe('Loyer');
    expect(
      within(options()[0]!).getByText('Compte joint').closest('[title]')?.getAttribute('title'),
    ).toBe('Compte joint');
    expect(screen.getByText('2 suggestions')).toBeTruthy();
  });

  it('moves with the arrows, applies with Enter and keeps the date', async () => {
    const onSubmit = vi.fn();
    renderTransaction({ onSubmit });
    fireEvent.change(screen.getByLabelText(/^Date comptable/), {
      target: { value: '2026-11-08' },
    });
    await suggestions();

    press('ArrowUp');
    expect(label().getAttribute('aria-activedescendant')).toBe(options()[1]?.id);
    press('ArrowDown');
    expect(label().getAttribute('aria-activedescendant')).toBe(options()[0]?.id);
    expect(options()[0]?.getAttribute('aria-selected')).toBe('true');
    press('Enter');

    expect(label().value).toBe('Loyer');
    expect(label().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(label());
    expect(value(/^Date comptable/)).toBe('2026-11-08');
    expect(value(/^Compte/)).toBe('joint');
    expect(value(/^Montant/)).toBe('850.00');
    expect(value('Catégorie')).toBe('Logement');
    expect(screen.getByText('Repris de l’entrée du 5 nov. 2026', { exact: false })).toBeTruthy();
    expect(text(screen.getByText(/Montant variable/))).toBe(
      'Montant variable : de 840,00 € à 850,00 €',
    );
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      accountId: 'joint',
      amount: { value: '-850.00', assetCode: 'EUR' },
      bookedOn: '2026-11-08',
      categoryId: 'housing',
      counterparty: 'SCI Les Tilleuls',
      rawLabel: 'Loyer',
      paymentMethod: 'CARD',
    });
  });

  it('applies on click and drops both hints when the label is typed again', async () => {
    renderTransaction();
    await suggestions();
    fireEvent.click(options()[0]!);
    expect(screen.getByText(/Repris de/)).toBeTruthy();
    expect(screen.getByText(/Montant variable/)).toBeTruthy();

    type('Loyer bis');

    expect(screen.queryByText(/Repris de/)).toBeNull();
    expect(screen.queryByText(/Montant variable/)).toBeNull();
  });

  it('closes on Escape keeping the text and the dialog, and on leaving the field', async () => {
    const { close } = renderTransaction();
    await suggestions();

    press('Escape');
    expect(label().getAttribute('aria-expanded')).toBe('false');
    expect(label().value).toBe('loy');
    expect(close).not.toHaveBeenCalled();
    press('Escape');
    expect(close).toHaveBeenCalledTimes(1);

    press('ArrowDown');
    await waitFor(() => expect(label().getAttribute('aria-expanded')).toBe('true'));
    press('ArrowDown');
    fireEvent.blur(label());
    expect(label().getAttribute('aria-expanded')).toBe('false');
    expect(label().value).toBe('loy');
  });

  it('opens on three loading options without any value', async () => {
    api.suggest.mockReturnValue(new Promise(() => undefined));
    renderTransaction();
    type('loy');

    const list = await screen.findByRole('listbox', { name: 'Entrées précédentes' });
    expect(list.getAttribute('aria-busy')).toBe('true');
    expect(list.querySelectorAll('li')).toHaveLength(3);
    expect(list.querySelector('[data-skeleton]')).not.toBeNull();
    const first = list.querySelector('li')!;
    expect(first.querySelectorAll('strong [data-skeleton]')).toHaveLength(1);
    expect(
      first.querySelector('strong')!.previousElementSibling?.querySelector('[data-skeleton]'),
    ).not.toBeNull();
    expect(first.querySelectorAll('span[class*="meta"] > span')).toHaveLength(2);
    expect(text(list)).toBe('');
    expect(screen.queryByRole('option', { name: /Loyer/ })).toBeNull();
  });

  it('stays closed and silent when nothing matches', async () => {
    answers([]);
    renderTransaction();
    type('zzz');
    await waitFor(() => expect(api.suggest).toHaveBeenCalled());
    await waitFor(() => expect(label().getAttribute('aria-expanded')).toBe('false'));

    expect(screen.queryByText(/suggestion/i)).toBeNull();
  });

  it('says the suggestions are unavailable on a throttle and still lets the entry be saved', async () => {
    api.suggest.mockResolvedValue({ error: {}, response: new Response(null, { status: 429 }) });
    const onSubmit = vi.fn();
    renderTransaction({ onSubmit });
    type('loy');

    expect(await screen.findByText('Suggestions indisponibles')).toBeTruthy();
    expect(label().getAttribute('aria-expanded')).toBe('false');
    fireEvent.change(screen.getByLabelText(/^Montant/), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('masks the amounts in the options and the variation hint', async () => {
    setAmountsHidden(true);
    renderTransaction();
    await suggestions();

    expect(text(options()[0])).not.toContain('850');
    expect(options()[0]?.getAttribute('aria-label')).toContain('Montant masqué');
    expect(options()[0]?.getAttribute('aria-label')).not.toContain('850');
    fireEvent.click(options()[0]!);
    expect(text(screen.getByText(/Montant variable/))).toBe(
      'Montant variable : de •••••• à ••••••',
    );
  });

  it('offers nothing on a saved transaction', async () => {
    renderTransaction({
      transaction: {
        id: 'tx',
        accountId: 'current',
        amount: { value: '-1.00', assetCode: 'EUR' },
        bookedOn: '2026-11-01',
        nature: 'EXPENSE',
        rawLabel: 'Loyer',
        source: 'MANUAL',
        splits: [],
        state: 'BOOKED',
        version: 1,
      } as unknown as Transaction,
    });
    type('Loyer de novembre');
    await act(() => new Promise((resolve) => setTimeout(resolve, 260)));

    expect(label().getAttribute('role')).toBeNull();
    expect(screen.queryByRole('listbox', { name: 'Entrées précédentes' })).toBeNull();
    expect(api.suggest).not.toHaveBeenCalled();
  });
});

describe('LabelSuggestionField on a new transfer', () => {
  function renderTransfer(lockedSourceAccountId?: string) {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <TransferForm
          accounts={[current, savings, joint]}
          defaults={lockedSourceAccountId ? { lockedSourceAccountId } : undefined}
          onSubmit={vi.fn()}
          pending={false}
          submitError={null}
        />
      </QueryClientProvider>,
    );
  }

  async function pick() {
    fireEvent.change(label(), { target: { value: 'épa' } });
    fireEvent.click(await screen.findByRole('option', { name: /Épargne mensuelle/ }));
  }

  it('shows the two accounts and fills them with the amount', async () => {
    answers([monthly]);
    renderTransfer();
    fireEvent.change(label(), { target: { value: 'épa' } });
    const option = await screen.findByRole('option', { name: /Épargne mensuelle/ });
    expect(within(option).getByText('Compte courant > Livret A')).toBeTruthy();
    expect(option.getAttribute('aria-label')).toContain('Compte courant > Livret A, ');
    expect(option.querySelector('strong')!.previousElementSibling).toBeNull();
    expect(option.querySelector('[data-icon]')).toBeNull();
    expect(api.suggest.mock.calls[0]?.[0].query.kind).toBe('TRANSFER');

    fireEvent.click(option);

    expect(label().value).toBe('Épargne mensuelle');
    expect(value('Compte source')).toBe('current');
    expect(value('Compte de destination')).toBe('savings');
    expect(value(/^Montant \(EUR\)/)).toBe('200.00');
    expect(value('Date')).toBe('2026-11-10');
  });

  it('never replaces a source fixed by the screen that opened the form', async () => {
    answers([monthly]);
    renderTransfer('joint');

    await pick();

    expect(value('Compte source')).toBe('joint');
    expect(value('Compte de destination')).toBe('savings');
  });
});
