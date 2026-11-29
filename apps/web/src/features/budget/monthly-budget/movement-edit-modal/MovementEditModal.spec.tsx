import type { Account, Transaction } from '@cadran/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { createQueryClient } from '@/lib/queryClient';
import { MovementEditModal } from './MovementEditModal';

const api = vi.hoisted(() => ({
  getTransaction: vi.fn(),
  listAccounts: vi.fn(),
  listCategories: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
vi.mock('@/features/auth/useWorkspaceTimeZone', () => ({ useWorkspaceTimeZone: () => 'UTC' }));

const account = {
  id: 'account-1',
  label: 'Compte courant',
  assetCode: 'EUR',
  openedOn: '2026-01-01',
  status: 'ACTIVE',
  isPrimary: true,
} as Account;

const stored = {
  id: 'transaction-1',
  accountId: account.id,
  amount: { value: '-42.90', assetCode: 'EUR' },
  nature: 'EXPENSE',
  state: 'BOOKED',
  source: 'MANUAL',
  bookedOn: '2026-03-14',
  rawLabel: 'Courses',
  displayLabel: 'Courses',
  splits: [],
  version: 1,
} as unknown as Transaction;

const success = (data: unknown) => ({ data, response: new Response('{}', { status: 200 }) });

describe('MovementEditModal', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows a frozen, empty edit form while the movement loads', async () => {
    let resolve!: (value: unknown) => void;
    api.getTransaction.mockReturnValue(new Promise((done) => (resolve = done)));
    api.listAccounts.mockResolvedValue(
      success({ items: [account], page: 1, pageSize: 100, total: 1 }),
    );
    api.listCategories.mockResolvedValue(success({ items: [], page: 1, pageSize: 100, total: 0 }));
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MovementEditModal close={vi.fn()} onSaved={vi.fn()} transactionId={stored.id} />
      </QueryClientProvider>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Modifier la transaction' });
    const skeleton = within(dialog).getByTestId('movement-edit-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(within(dialog).getAllByRole('status')).toHaveLength(1);
    const frozen = skeleton.querySelector('fieldset')!;
    expect(frozen.disabled).toBe(true);
    expect(frozen.hasAttribute('inert')).toBe(true);
    expect(frozen.getAttribute('aria-hidden')).toBe('true');
    for (const field of frozen.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      'input:not([type="checkbox"]), select',
    )) {
      expect(field.value).toBe('');
    }

    resolve(success(stored));
    await waitFor(() => expect(screen.queryByTestId('movement-edit-skeleton')).toBeNull());
    expect((screen.getByLabelText('Libellé') as HTMLInputElement).value).toBe('Courses');
  });
});
