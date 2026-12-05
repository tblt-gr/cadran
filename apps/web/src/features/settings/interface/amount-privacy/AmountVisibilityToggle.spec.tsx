import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import {
  AMOUNT_MASK,
  applyStoredAmountsHidden,
  areAmountsHidden,
  chooseAmountsHidden,
  setAmountsHidden,
} from '@/lib/amountPrivacy';
import { formatAmount } from '@/lib/decimal';
import { AmountVisibilityToggle } from './AmountVisibilityToggle';

const api = vi.hoisted(() => ({
  readInterfacePreferences: vi.fn(),
  saveInterfacePreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const preferences = {
  includeUpcoming: true,
  dashboardPins: [],
  amountsHidden: false,
  showEmptyTransferAccounts: false,
  showEmergencyFund: true,
  theme: 'dark',
  accent: 'platine',
  language: 'fr',
  performanceColumns: {},
  version: 1,
};
const answer = (status: number, data: unknown) =>
  Promise.resolve({
    ...(status === 200 ? { data } : { error: { status } }),
    response: new Response('{}', { status }),
  });

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Screen />
    </QueryClientProvider>,
  );
}

function Screen() {
  useAmountPrivacy();

  return (
    <>
      <AmountVisibilityToggle />
      <input aria-label="Brouillon" />
      <MoneyValue value={formatAmount('1234.56', 'EUR', 'fr')} />
      <p title={formatAmount('9876.54', 'EUR', 'fr')}>Solde</p>
      <span>12,5 %</span>
    </>
  );
}

describe('amount privacy', () => {
  beforeEach(() => {
    api.readInterfacePreferences.mockReturnValue(answer(200, preferences));
    api.saveInterfacePreferences.mockImplementation(({ body }) => answer(200, body));
  });

  afterEach(() => {
    cleanup();
    act(() => setAmountsHidden(false));
    window.localStorage.clear();
  });

  it('hides and shows every amount, keeping percentages and leaking nothing in the DOM', () => {
    const { container } = renderScreen();
    expect(container.textContent).toContain('1 234,56');

    const button = screen.getByRole('button', { name: 'Masquer les montants' });
    button.focus();
    fireEvent.click(button);

    const hiddenButton = screen.getByRole('button', { name: 'Afficher les montants' });
    expect(hiddenButton.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(hiddenButton);
    const html = container.innerHTML;
    expect(html).not.toMatch(/1.?234|9.?876/);
    expect(container.textContent).toContain(AMOUNT_MASK);
    expect(container.textContent).toContain('Montant masqué');
    expect(container.textContent).toContain('12,5 %');
    expect(container.querySelector('p')?.getAttribute('title')).toBe(AMOUNT_MASK);
    expect(container.querySelector('span[aria-hidden="true"]')?.textContent).toBe(AMOUNT_MASK);

    fireEvent.click(hiddenButton);
    expect(container.textContent).toContain('1 234,56');
    expect(
      screen.getByRole('button', { name: 'Masquer les montants' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('keeps drafts, nodes and the toggle focus across toggles', () => {
    renderScreen();
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Brouillon' });
    fireEvent.change(input, { target: { value: 'en cours' } });
    const button = screen.getByRole('button', { name: 'Masquer les montants' });
    button.focus();

    for (let toggle = 0; toggle < 2; toggle += 1) {
      fireEvent.click(button);
      expect(screen.getByRole('textbox', { name: 'Brouillon' })).toBe(input);
      expect(input.value).toBe('en cours');
      expect(document.activeElement).toBe(button);
    }
  });

  it('saves the choice with the workspace and mirrors it for the first paint', async () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Masquer les montants' }));
    expect(window.localStorage.getItem('cadran.amountsHidden.mirror')).toBe('1');
    await waitFor(() =>
      expect(api.saveInterfacePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ body: { ...preferences, amountsHidden: true } }),
      ),
    );
  });

  it('keeps a mask that could not be saved, and says so', async () => {
    api.saveInterfacePreferences.mockReturnValue(answer(500, null));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Masquer les montants' }));
    expect((await screen.findByRole('status')).textContent).toContain('L’enregistrement a échoué');
    act(() => applyStoredAmountsHidden(false, false));
    expect(areAmountsHidden()).toBe(true);
  });

  it('undoes a reveal that could not be saved', async () => {
    act(() => setAmountsHidden(true));
    api.readInterfacePreferences.mockReturnValue(
      answer(200, { ...preferences, amountsHidden: true }),
    );
    api.saveInterfacePreferences.mockReturnValue(answer(500, null));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher les montants' }));
    await waitFor(() => expect(areAmountsHidden()).toBe(true));
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('never lets an older stored value unmask a newer choice', () => {
    act(() => chooseAmountsHidden(true));
    act(() => applyStoredAmountsHidden(false, true));
    act(() => applyStoredAmountsHidden(false, false));
    expect(areAmountsHidden()).toBe(true);
    // Once the server agrees, its later values rule again.
    act(() => applyStoredAmountsHidden(true, false));
    act(() => applyStoredAmountsHidden(false, false));
    expect(areAmountsHidden()).toBe(false);
  });

  it.each([
    [{}, true],
    [{ 'cadran.amountsHidden.mirror': '0' }, false],
    [{ 'cadran.amountsHidden.mirror': '1' }, true],
    // A choice still to import holds over a mirror that says shown.
    [{ 'cadran.amountsHidden.mirror': '0', 'cadran.amountsHidden': '1' }, true],
  ])('paints first from %o with amounts hidden: %s', async (storage, hidden) => {
    for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
    vi.resetModules();
    const fresh = await import('@/lib/amountPrivacy');
    expect(fresh.areAmountsHidden()).toBe(hidden);
  });

  it('masks an exact zero too, as it is still an amount', () => {
    act(() => setAmountsHidden(true));
    expect(formatAmount('0', 'EUR', 'fr')).toBe(AMOUNT_MASK);
  });
});
