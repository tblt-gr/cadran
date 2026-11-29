import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { BalanceSnapshotsList } from './BalanceSnapshotsList';

const api = vi.hoisted(() => ({
  listAccountBalances: vi.fn(),
  withdrawAccountBalance: vi.fn(),
}));

vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const active = {
  id: '00000000-0000-7000-8000-0000000000b1',
  accountId: 'courant',
  asOf: '2026-01-15',
  amount: { value: '100.00', assetCode: 'EUR' },
  source: 'MANUAL' as const,
  reconciliationStatus: 'UNRECONCILED' as const,
  comment: null,
  active: true,
  version: 1,
  recordedAt: '2026-10-17T09:00:00+00:00',
  supersededAt: null,
};

function ok(value: unknown, status = 200) {
  return Promise.resolve({ data: value, response: new Response('{}', { status }) });
}

function refused(day: string) {
  return Promise.resolve({
    error: {
      type: '/problems/account-balance-insufficient',
      title: 'Insufficient balance',
      status: 422,
      accountId: 'courant',
      field: 'amount',
      firstNegativeOn: day,
    },
    response: new Response('{}', { status: 422 }),
  });
}

function renderList() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <BalanceSnapshotsList accountId="courant" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listAccountBalances.mockImplementation(() =>
    ok({ items: [active], page: 1, pageSize: 100, total: 1 }),
  );
});

afterEach(() => cleanup());

it('lists an active relevé and withdraws it', async () => {
  api.withdrawAccountBalance.mockImplementation(() =>
    ok({ ...active, active: false, version: 2, supersededAt: '2026-10-21T16:00:00+00:00' }),
  );
  renderList();

  expect(await screen.findByText('100,00 €')).toBeTruthy();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }),
  );
  fireEvent.click(screen.getByRole('menuitem', { name: 'Retirer le relevé du 15/01/2026' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Retirer le relevé' }));

  await waitFor(() => expect(api.withdrawAccountBalance).toHaveBeenCalledOnce());
  expect(api.withdrawAccountBalance.mock.calls[0]?.[0].body).toEqual({ version: 1 });
  expect(api.withdrawAccountBalance.mock.calls[0]?.[0].path).toEqual({
    id: 'courant',
    snapshotId: active.id,
  });
});

it('announces a dated floor refusal and keeps the confirmation pending', async () => {
  api.withdrawAccountBalance.mockImplementation(() => refused('2026-01-20'));
  renderList();

  fireEvent.click(
    await screen.findByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }),
  );
  fireEvent.click(screen.getByRole('menuitem', { name: 'Retirer le relevé du 15/01/2026' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Retirer le relevé' }));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/Retrait impossible/);
  expect(alert.querySelector('time')?.getAttribute('datetime')).toBe('2026-01-20');
  expect(screen.getByRole('button', { name: 'Retirer le relevé' })).toBeTruthy();
});

it('offers no withdrawal on a relevé that is already withdrawn', async () => {
  api.listAccountBalances.mockImplementation(() =>
    ok({ items: [{ ...active, active: false }], page: 1, pageSize: 100, total: 1 }),
  );
  renderList();

  expect(await screen.findByText('Retiré')).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: /Retirer/ })).toBeNull();
});

it('offers no withdrawal on a calculated relevé', async () => {
  api.listAccountBalances.mockImplementation(() =>
    ok({ items: [{ ...active, source: 'CALCULATED' }], page: 1, pageSize: 100, total: 1 }),
  );
  renderList();

  expect(await screen.findByText('100,00 €')).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: /Retirer/ })).toBeNull();
});

it('shows a loading skeleton, an empty message and a retry on error', async () => {
  api.listAccountBalances.mockImplementation(() => new Promise(() => undefined));
  renderList();
  expect(screen.getByTestId('balance-day-list-skeleton')).toBeTruthy();
  cleanup();

  api.listAccountBalances.mockImplementation(() =>
    ok({ items: [], page: 1, pageSize: 100, total: 0 }),
  );
  renderList();
  expect(await screen.findByText('Aucun relevé enregistré.')).toBeTruthy();
  cleanup();

  api.listAccountBalances.mockImplementation(() => ok({}, 500));
  renderList();
  expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy();
});

it('says when older relevés are not listed', async () => {
  api.listAccountBalances.mockImplementation(() =>
    ok({ items: [active], page: 1, pageSize: 100, total: 150 }),
  );
  renderList();

  expect(await screen.findByText(/1 relevés affichés sur 150/)).toBeTruthy();
});
