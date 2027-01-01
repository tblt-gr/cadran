import { createQueryClient } from '@/lib/queryClient';
import type { Account } from '@cadran/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AppShell } from '@/components/layout/app-shell/AppShell';
import { AccountDetailActions } from './AccountDetailActions';

const account = {
  id: '00000000-0000-7000-8000-0000000000d1',
  label: 'Livret A',
  kind: 'SAVINGS',
  valuationMode: 'TRANSACTIONS',
  status: 'ACTIVE',
  editable: true,
  version: 1,
  valuation: { snapshotId: null, reconciliationStatus: null },
} as unknown as Account;

function stubPhone(phone: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: phone && query === '(max-width: 767px)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function renderActions(
  tab: 'balance' | 'operations' | 'account',
  onAddTransfer = vi.fn(),
  shown: Account = account,
) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <AppShell path="/accounts/00000000-0000-7000-8000-000000000001" setPath={vi.fn()}>
        <AccountDetailActions
          account={shown}
          creatable={shown.status === 'ACTIVE'}
          onAddTransaction={vi.fn()}
          onAddTransfer={onAddTransfer}
          onOpenRules={vi.fn()}
          onReconcile={vi.fn()}
          onToggleWithdrawn={vi.fn()}
          showWithdrawn={false}
          tab={tab}
        />
      </AppShell>
    </QueryClientProvider>,
  );
  return onAddTransfer;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function openAccountMenu() {
  fireEvent.click(screen.getByRole('button', { name: /^Actions du compte/ }));
}

describe('AccountDetailActions balance record', () => {
  it.each([false, true])('opens the record modal from the Compte tab (phone: %s)', (phone) => {
    stubPhone(phone);
    renderActions('account');

    openAccountMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Enregistrer un solde' }));

    expect(screen.getByRole('dialog', { name: /solde/i })).toBeTruthy();
  });

  it.each([
    [{ status: 'ACTIVE', editable: false }, /lecture seule/i],
    [{ status: 'ARCHIVED', editable: false }, /archivé/i],
  ])('keeps the item disabled with its reason (%o)', (state, reason) => {
    stubPhone(false);
    renderActions('account', vi.fn(), { ...account, ...state } as Account);

    openAccountMenu();

    const item = screen.getByRole('menuitem', {
      name: /^Enregistrer un solde/,
    }) as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    expect(item.getAttribute('aria-label')).toMatch(reason);
  });

  it.each(['account', 'balance'] as const)(
    'records the balance of a past day of a closed account from the %s tab',
    (tab) => {
      stubPhone(false);
      renderActions(tab, vi.fn(), { ...account, status: 'CLOSED', closedOn: '2026-08-31' });

      if (tab === 'account') openAccountMenu();
      fireEvent.click(
        screen.getByRole(tab === 'account' ? 'menuitem' : 'button', {
          name: 'Enregistrer un solde',
        }),
      );

      expect(screen.getByRole('dialog', { name: /solde/i })).toBeTruthy();
    },
  );

  it('omits the item on a portfolio valued account', () => {
    stubPhone(false);
    renderActions('account', vi.fn(), {
      ...account,
      kind: 'PORTFOLIO',
      valuationMode: 'PORTFOLIO',
    } as Account);

    openAccountMenu();

    expect(screen.queryByRole('menuitem', { name: /Enregistrer un solde/ })).toBeNull();
  });

  it('records from the primary button only on the Solde tab, without a duplicate item', () => {
    stubPhone(false);
    renderActions('balance');

    expect(screen.getAllByRole('button', { name: 'Enregistrer un solde' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Actions du compte/ })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Enregistrer un solde/ })).toBeNull();
  });
});

describe('AccountDetailActions on a phone', () => {
  it('shows the primary action as an icon and moves the transfer into a menu', () => {
    stubPhone(true);
    const onAddTransfer = renderActions('operations');

    expect(screen.getByRole('button', { name: 'Nouvelle opération' }).textContent).toBe('');
    expect(screen.queryByRole('button', { name: 'Nouveau virement' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Autres actions de la page' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Nouveau virement' }));
    expect(onAddTransfer).toHaveBeenCalledOnce();
  });

  it('keeps a single three-dot menu on the account tab, transfer included', () => {
    stubPhone(true);
    renderActions('account');

    expect(screen.queryByRole('button', { name: 'Autres actions de la page' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Actions du compte/ }));
    expect(screen.getByRole('menuitem', { name: /Nouveau virement/ })).toBeTruthy();
  });
});
