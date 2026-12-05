import type { Account } from '@cadran/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { createQueryClient } from '@/lib/queryClient';
import { TransactionMainFields } from './TransactionMainFields';
import type { TransactionFormValues } from '@/features/transactions/transaction-form/transactionFormValues';

const account = {
  id: 'account-1',
  label: 'Compte courant',
  assetCode: 'EUR',
  status: 'ACTIVE',
  valuation: { amount: { value: '100.00', assetCode: 'EUR' } },
} as unknown as Account;

const values = {
  accountId: 'account-1',
  amountValue: '',
  bookedOn: '2026-11-10',
  nature: 'EXPENSE',
  paymentMethod: '',
  rawLabel: '',
  userLabel: '',
} as unknown as TransactionFormValues;

function renderFields(overrides: Partial<Parameters<typeof TransactionMainFields>[0]> = {}) {
  const onChange = vi.fn();
  const onAccountChosen = vi.fn();
  render(
    <TransactionMainFields
      accounts={[account]}
      amountAssetCode="EUR"
      appliedSuggestion={null}
      balanceAfter={null}
      direction={null}
      editing={false}
      errors={{}}
      insufficient={null}
      onAccountChosen={onAccountChosen}
      onApplySuggestion={vi.fn()}
      onChange={onChange}
      rawLabelLocked={false}
      resolvedAccountId="account-1"
      showErrors={false}
      upcomingHintId="upcoming-hint"
      upcoming={false}
      values={values}
      {...overrides}
    />,
    {
      // The label of a new entry reads the previous ones.
      wrapper: ({ children }) => (
        <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>
      ),
    },
  );
  return { onAccountChosen, onChange };
}

afterEach(cleanup);

it('names every field accessibly', () => {
  renderFields();
  for (const name of ['Compte', /^Date comptable/, 'Libellé', 'Montant']) {
    expect(screen.getByLabelText(name)).toBeTruthy();
  }
});

it('reports the account choice and the typed amount unchanged as a string', () => {
  const { onAccountChosen, onChange } = renderFields();
  fireEvent.change(screen.getByLabelText('Compte'), { target: { value: '' } });
  expect(onAccountChosen).toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Montant'), { target: { value: '12.30' } });
  expect(onChange).toHaveBeenCalledWith('amountValue', '12.30');
});

it('flags an invalid amount and links its message', () => {
  renderFields({ errors: { amountValue: true } as never, showErrors: true });
  const input = screen.getByLabelText('Montant');
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(input.getAttribute('aria-describedby')).toBeTruthy();
});

it('locks the account and explains why when editing', () => {
  renderFields({ editing: true });
  expect((screen.getByLabelText('Compte') as HTMLSelectElement).disabled).toBe(true);
});

it('shows the read-only raw label beside the editable display label', () => {
  renderFields({ rawLabelLocked: true });
  expect((screen.getByLabelText('Libellé d’origine') as HTMLInputElement).readOnly).toBe(true);
});

it('flags an amount that would overdraw the account and links the dated message', () => {
  renderFields({ insufficient: { day: '2026-11-05', refused: false } });
  const input = screen.getByLabelText('Montant');
  expect(input.getAttribute('aria-invalid')).toBe('true');
  const ids = input.getAttribute('aria-describedby')?.trim().split(' ') ?? [];
  const message = document.getElementById(ids[ids.length - 1] ?? '');
  expect(message?.textContent).toBe(
    'Solde insuffisant : ce montant mettrait le compte en négatif le 5 novembre 2026.',
  );
  expect(message?.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-05');
  expect(document.activeElement).not.toBe(input);
});

it('moves focus to the amount once the server refused the balance', () => {
  renderFields({ insufficient: { day: '2026-11-05', refused: true } });
  expect(document.activeElement).toBe(screen.getByLabelText('Montant'));
});
