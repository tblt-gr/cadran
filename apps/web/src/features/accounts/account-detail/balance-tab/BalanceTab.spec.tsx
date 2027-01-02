import type { Account, AccountBalanceSnapshot } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { BalanceTab } from './BalanceTab';
import { WithdrawnBalancesToggle } from './WithdrawnBalancesToggle';

const api = vi.hoisted(() => ({
  listAccountBalances: vi.fn(),
  withdrawAccountBalance: vi.fn(),
  correctAccountBalance: vi.fn(),
  recordAccountBalance: vi.fn(),
}));

vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const manual: AccountBalanceSnapshot = {
  id: '00000000-0000-7000-8000-0000000000b1',
  accountId: 'courant',
  asOf: '2026-01-15',
  amount: { value: '100.00', assetCode: 'EUR' },
  source: 'MANUAL',
  reconciliationStatus: 'UNRECONCILED',
  comment: null,
  active: true,
  version: 3,
  recordedAt: '2026-10-17T09:00:00+00:00',
  supersededAt: null,
};
const reconciled: AccountBalanceSnapshot = {
  ...manual,
  id: '00000000-0000-7000-8000-0000000000b2',
  asOf: '2026-02-15',
  source: 'IMPORT',
  reconciliationStatus: 'RECONCILED',
  amount: { value: '12345678901234567890.123456789', assetCode: 'EUR' },
};
const withdrawn: AccountBalanceSnapshot = {
  ...manual,
  id: '00000000-0000-7000-8000-0000000000b3',
  asOf: '2025-12-31',
  active: false,
};

const account = {
  id: 'courant',
  label: 'Compte courant',
  status: 'ACTIVE',
  editable: true,
  assetCode: 'EUR',
  openedOn: '2020-01-01',
  closedOn: null,
  valuation: {
    accountId: 'courant',
    requestedOn: '2026-09-24',
    asOf: null,
    amount: null,
    display: null,
    belowDisplayStep: false,
    basis: null,
    derivation: null,
    reason: null,
    source: null,
    ageDays: null,
    quality: 'MISSING',
    reconciliationStatus: null,
    snapshotId: null,
    version: null,
  },
} as unknown as Account;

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

function page(items: unknown[], total = items.length) {
  return ok({ items, page: 1, pageSize: 100, total });
}

/** The page owns the state: the toggle sits in the header, the list in the tab. */
function Harness({ tabAccount }: { tabAccount: Account }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <WithdrawnBalancesToggle
        accountId={tabAccount.id}
        onToggle={() => setShown(!shown)}
        pressed={shown}
      />
      <BalanceTab account={tabAccount} showWithdrawn={shown} />
    </>
  );
}

function renderTab(tabAccount: Account = account) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  return {
    invalidate,
    ...render(
      <QueryClientProvider client={queryClient}>
        <Harness tabAccount={tabAccount} />
      </QueryClientProvider>,
    ),
  };
}

async function loaded() {
  await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
}

function toggle() {
  return screen.getByRole<HTMLButtonElement>('button', { name: 'Afficher les soldes retirés' });
}

function balanceRows() {
  return within(screen.getByRole('list', { name: 'Soldes enregistrés sur ce compte' }))
    .getAllByRole('listitem')
    .filter((item) => item.hasAttribute('data-clickable'));
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listAccountBalances.mockImplementation(() => page([manual, reconciled, withdrawn]));
});
afterEach(cleanup);

describe('BalanceTab', () => {
  it('shows the real chrome while loading, then every balance with text statuses', async () => {
    api.listAccountBalances.mockImplementation(() => new Promise(() => undefined));
    renderTab();
    // The tab has no title of its own and no record button: the page header records the balance.
    expect(screen.queryByRole('heading', { name: 'Solde' })).toBeNull();
    expect(screen.getByTestId('balance-day-list-skeleton').getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByText('100,00 €')).toBeNull();
    cleanup();

    api.listAccountBalances.mockImplementation(() => page([manual, reconciled, withdrawn]));
    renderTab();
    await loaded();
    fireEvent.click(toggle());
    const rows = balanceRows();
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText('Non rapproché')).toBeTruthy();
    expect(within(rows[0]!).getByText('Saisie')).toBeTruthy();
    expect(within(rows[1]!).getByText('Rapproché')).toBeTruthy();
    expect(rows[1]!.textContent).toMatch(/12\s345\s678\s901\s234\s567\s890,12/);
    // A withdrawn balance says so in words, keeps a disabled menu and is greyed.
    expect(within(rows[2]!).getByText('Retiré')).toBeTruthy();
    expect(
      (
        within(rows[2]!).getByRole('button', {
          name: /Actions pour le relevé/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(rows[2]!.className).toMatch(/muted/);
  });

  it('hides withdrawn balances by default and toggles them with the eye button', async () => {
    renderTab();
    await loaded();
    expect(balanceRows()).toHaveLength(2);
    expect(screen.queryByText('Retiré')).toBeNull();
    // A native button: Enter and Space activate it in the browser.
    expect(toggle().type).toBe('button');
    toggle().focus();
    expect(document.activeElement).toBe(toggle());
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(toggle().classList.contains('icon-ghost')).toBe(true);
    expect(toggle().title).toBe('Afficher les soldes retirés');
    const hiddenIcon = toggle().innerHTML;

    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(toggle().innerHTML).not.toBe(hiddenIcon);
    expect(balanceRows()).toHaveLength(3);
    expect(screen.getByText('Retiré')).toBeTruthy();

    fireEvent.click(toggle());
    expect(balanceRows()).toHaveLength(2);
    expect(screen.queryByText('Retiré')).toBeNull();
  });

  it('disables the toggle while loading and without any withdrawn balance', async () => {
    api.listAccountBalances.mockImplementation(() => new Promise(() => undefined));
    renderTab();
    expect(toggle().disabled).toBe(true);
    cleanup();

    api.listAccountBalances.mockImplementation(() => page([manual, reconciled]));
    renderTab();
    await loaded();
    expect(toggle().disabled).toBe(true);
  });

  it('points to the toggle when every balance is withdrawn and hidden', async () => {
    api.listAccountBalances.mockImplementation(() => page([withdrawn], 150));
    renderTab();
    expect(await screen.findByText('Aucun solde actif')).toBeTruthy();
    expect(screen.getByText(/bouton œil « Afficher les soldes retirés »/)).toBeTruthy();
    expect(screen.getByText(/1 relevés affichés sur 150/)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Soldes enregistrés sur ce compte' })).toBeNull();

    fireEvent.click(toggle());
    expect(screen.queryByText('Aucun solde actif')).toBeNull();
    await waitFor(() => expect(balanceRows()).toHaveLength(1));
  });

  it('keeps the toggle usable on an account that no longer records balances', async () => {
    renderTab({ ...account, status: 'ARCHIVED', editable: false });
    await loaded();
    expect(toggle().disabled).toBe(false);
    expect(screen.getByText('Un compte archivé n’accepte plus de nouveau solde.')).toBeTruthy();
  });

  it('shows the balances of a closed account without any way to change them', async () => {
    window.history.replaceState({}, '', '/accounts/a?tab=balance&action=record-balance');
    renderTab({ ...account, status: 'CLOSED', closedOn: '2026-08-31' });
    await loaded();
    const menus = screen.getAllByRole('button', { name: /^Actions pour le relevé du/ });
    expect(menus.length).toBeGreaterThan(0);
    expect(menus.every((menu) => (menu as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Détail du relevé du 15/02/2026' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('removes a withdrawn row from view and enables the toggle', async () => {
    api.listAccountBalances.mockImplementation(() => page([manual, reconciled]));
    api.withdrawAccountBalance.mockImplementation(() => {
      api.listAccountBalances.mockImplementation(() =>
        page([{ ...manual, active: false }, reconciled]),
      );
      return ok({ ...manual, active: false });
    });
    renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Retirer le relevé du/ }));
    expect(screen.getByText(/réafficher avec le bouton œil/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer le relevé' }));
    await waitFor(() => expect(balanceRows()).toHaveLength(1));
    expect(
      screen.queryByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }),
    ).toBeNull();
    expect(toggle().disabled).toBe(false);
  });

  it('opens a detail dialog with source, reconciliation, state and recording date', async () => {
    renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Détail du relevé du 15/02/2026' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Import')).toBeTruthy();
    expect(within(dialog).getByText('Rapproché')).toBeTruthy();
    expect(within(dialog).getByText('Actif')).toBeTruthy();
    expect(within(dialog).getByText('Enregistré le')).toBeTruthy();
    expect(within(dialog).getByText('Aucun commentaire')).toBeTruthy();
  });

  it('shows an explicit empty state', async () => {
    api.listAccountBalances.mockImplementation(() => page([]));
    renderTab();
    expect(await screen.findByText('Aucun solde enregistré')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enregistrer un solde' })).toBeNull();
  });

  it('shows a retry alert and recovers', async () => {
    api.listAccountBalances.mockImplementationOnce(() => ok({}, 500));
    renderTab();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch('Les soldes sont indisponibles');
    fireEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    await screen.findByRole('list', { name: 'Soldes enregistrés sur ce compte' });
    expect(api.listAccountBalances).toHaveBeenCalledTimes(2);
  });

  it('renders an uncomputable amount as a dash on a greyed row, never zero', async () => {
    api.listAccountBalances.mockImplementation(() => page([{ ...manual, amount: null }]));
    renderTab();
    await loaded();
    const row = within(screen.getByRole('list', { name: 'Soldes enregistrés sur ce compte' }))
      .getAllByRole('listitem')
      .find((item) => item.hasAttribute('data-clickable'))!;
    expect(row.textContent).toMatch('Non calculable');
    expect(row.textContent).not.toMatch(/0[,.]00/);
    expect(row.className).toMatch(/muted/);
  });

  it('notes a truncated list', async () => {
    api.listAccountBalances.mockImplementation(() => page([manual], 150));
    renderTab();
    expect(await screen.findByText(/1 relevés affichés sur 150/)).toBeTruthy();
  });

  it('withdraws after an inline confirmation and refreshes the figures', async () => {
    api.withdrawAccountBalance.mockImplementation(() => ok({ ...manual, active: false }));
    const { invalidate } = renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Retirer le relevé du/ }));
    expect(api.withdrawAccountBalance).not.toHaveBeenCalled();
    const confirm = await screen.findByRole('button', { name: 'Retirer le relevé' });
    await waitFor(() => expect(document.activeElement).toBe(confirm));
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(api.withdrawAccountBalance).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'courant', snapshotId: manual.id },
          body: { version: 3 },
        }),
      ),
    );
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['net-worth'] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['account-balances'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['account'] });
  });

  it('cancels a withdrawal without calling the API', async () => {
    renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Retirer le relevé du/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    expect(api.withdrawAccountBalance).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Retirer le relevé' })).toBeNull();
  });

  it('reports a stale withdrawal through the existing messages', async () => {
    api.withdrawAccountBalance.mockImplementation(() =>
      ok({ type: 'about:blank', title: 'Conflict', status: 409, code: 'STALE_VERSION' }, 409),
    );
    renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Retirer le relevé du/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer le relevé' }));
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.length).toBeGreaterThan(0);
  });

  it('announces a dated floor refusal and keeps the confirmation pending', async () => {
    api.withdrawAccountBalance.mockImplementation(() => refused('2026-01-20'));
    renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Retirer le relevé du/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer le relevé' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Retrait impossible/);
    expect(alert.querySelector('time')?.getAttribute('datetime')).toBe('2026-01-20');
    expect(alert.textContent).not.toMatch(/100/);
    expect(screen.getByRole('button', { name: 'Retirer le relevé' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeTruthy();
  });

  it('offers no correction on an imported balance but opens a manual one in correction mode', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    api.correctAccountBalance.mockImplementation(() => ok({ ...manual, version: 4 }));
    const { invalidate } = renderTab();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/02/2026' }));
    expect(screen.queryByRole('menuitem', { name: /Modifier le relevé/ })).toBeNull();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Modifier le relevé du/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Correction du relevé du 15\/01\/2026/)).toBeTruthy();
    expect((within(dialog).getByLabelText(/Montant/) as HTMLInputElement).value).toBe('100.00');
    fireEvent.change(within(dialog).getByLabelText(/Montant/), { target: { value: '110.50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la correction' }));
    await waitFor(() =>
      expect(api.correctAccountBalance).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'courant', snapshotId: manual.id },
          body: expect.objectContaining({ amount: '110.50', version: 3 }),
        }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['net-worth'] });
  });
});
