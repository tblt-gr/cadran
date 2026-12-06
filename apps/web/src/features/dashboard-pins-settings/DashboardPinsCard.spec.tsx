import type { InterfacePreferences } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { goalPin, indicatorPin, PINNABLE_INDICATORS } from '@/features/pins/dashboardPins';
import { DashboardPinsCard } from './DashboardPinsCard';

const api = vi.hoisted(() => ({ listGoals: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const GOAL = '00000000-0000-7000-8000-0000000000c1';
const OTHER_GOAL = '00000000-0000-7000-8000-0000000000c2';

function goal(id: string, label: string, endPeriod: string | null = null) {
  return { id, label, periodicity: 'MONTHLY', endPeriod };
}

function preferences(pins: InterfacePreferences['dashboardPins']): InterfacePreferences {
  return {
    includeUpcoming: true,
    dashboardPins: pins,
    amountsHidden: false,
    showEmptyTransferAccounts: false,
    showEmergencyFund: true,
    theme: 'dark',
    accent: 'platine',
    language: 'fr',
    performanceColumns: {},
    version: 1,
  };
}

function renderCard(pins: InterfacePreferences['dashboardPins'], onChange = vi.fn()) {
  api.listGoals.mockResolvedValue({
    data: {
      items: [
        goal(GOAL, 'Essentiel'),
        goal(OTHER_GOAL, 'Vacances'),
        goal('old', 'Ancien', '2020-01'),
      ],
      total: 3,
      page: 1,
      pageSize: 100,
    },
    response: new Response('{}', { status: 200 }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DashboardPinsCard onChange={onChange} preferences={preferences(pins)} />
    </QueryClientProvider>,
  );
  return onChange;
}

describe('DashboardPinsCard', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(cleanup);

  it('lists the pinned cards in order with the goal name from the goal list', async () => {
    renderCard([goalPin(GOAL), indicatorPin('cashIncome')]);

    const items = await screen.findAllByRole('listitem');
    await waitFor(() => expect(items[0]?.textContent).toContain('Essentiel'));
    expect(items[1]?.textContent).toContain('Revenus');
  });

  it('moves a card with the keyboard-operable buttons, saving the new order', async () => {
    const onChange = renderCard([indicatorPin('cashIncome'), indicatorPin('budgetExpenses')]);

    const down = await screen.findByRole('button', { name: 'Descendre la carte : Revenus' });
    fireEvent.click(down);

    expect(onChange).toHaveBeenCalledWith([
      indicatorPin('budgetExpenses'),
      indicatorPin('cashIncome'),
    ]);
    expect(
      (screen.getByRole('button', { name: 'Monter la carte : Revenus' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('reorders a card by dragging its handle and announces the new position', async () => {
    const onChange = renderCard([
      indicatorPin('cashIncome'),
      indicatorPin('budgetExpenses'),
      indicatorPin('cashSavingsRate'),
    ]);
    const handle = await screen.findByRole('button', { name: 'Déplacer la carte : Revenus' });
    const rows = screen.getAllByRole('listitem');
    // jsdom has no layout: each row is a 40px band stacked from the top.
    rows.forEach((row, index) => {
      row.getBoundingClientRect = () =>
        ({ top: index * 40, bottom: index * 40 + 40, height: 40 }) as DOMRect;
    });
    handle.setPointerCapture = vi.fn();
    handle.hasPointerCapture = () => true;
    handle.releasePointerCapture = vi.fn();

    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientY: 20 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 70 });
    expect(rows[1]?.hasAttribute('data-drop-after')).toBe(true);
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 70 });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([
      indicatorPin('budgetExpenses'),
      indicatorPin('cashIncome'),
      indicatorPin('cashSavingsRate'),
    ]);
    expect(screen.getByText('Revenus : position 2 sur 3.')).toBeTruthy();
  });

  it('moves a card with the arrow keys on its handle and lets Escape cancel a drag', async () => {
    const onChange = renderCard([indicatorPin('cashIncome'), indicatorPin('budgetExpenses')]);
    const handle = await screen.findByRole('button', { name: 'Déplacer la carte : Revenus' });

    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenCalledWith([
      indicatorPin('budgetExpenses'),
      indicatorPin('cashIncome'),
    ]);

    onChange.mockClear();
    fireEvent.keyDown(handle, { key: 'Escape' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('removes a card', async () => {
    const onChange = renderCard([indicatorPin('cashIncome'), indicatorPin('budgetExpenses')]);

    fireEvent.click(await screen.findByRole('button', { name: 'Retirer la carte : Dépenses' }));

    expect(onChange).toHaveBeenCalledWith([indicatorPin('cashIncome')]);
  });

  it('restores the three default cards', async () => {
    const onChange = renderCard([goalPin(GOAL)]);

    fireEvent.click(await screen.findByRole('button', { name: 'Rétablir les cartes par défaut' }));

    expect(onChange).toHaveBeenCalledWith([
      indicatorPin('cashIncome'),
      indicatorPin('budgetExpenses'),
      indicatorPin('cashSavingsRate'),
    ]);
  });

  it('adds the chosen indicators and goals not yet pinned, in a modal capped to the free slots', async () => {
    const pinned = [...PINNABLE_INDICATORS.slice(0, 6), 'netSavingsRate' as const].map(
      indicatorPin,
    );
    const onChange = renderCard(pinned);

    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('checkbox', { name: 'Revenus' })).toBeNull();
    expect(within(dialog).queryByRole('checkbox', { name: 'Ancien' })).toBeNull();
    expect(within(dialog).getByText('Encore 2 emplacements disponibles.')).toBeTruthy();

    fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Essentiel' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Virements vers l’épargne' }));
    expect(
      (within(dialog).getByRole('checkbox', { name: 'Vacances' }) as HTMLInputElement).disabled,
    ).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }));

    expect(onChange).toHaveBeenCalledWith([
      ...pinned,
      goalPin(GOAL),
      indicatorPin('savingsTransfers'),
    ]);
  });

  it('disables adding once nine cards are pinned and says nothing is pinned when empty', async () => {
    cleanup();
    renderCard(PINNABLE_INDICATORS.slice(0, 9).map(indicatorPin));
    expect(
      ((await screen.findByRole('button', { name: 'Ajouter' })) as HTMLButtonElement).disabled,
    ).toBe(true);

    cleanup();
    renderCard([]);
    expect(await screen.findByText(/Aucune carte épinglée/)).toBeTruthy();
  });

  it('keeps its disabled controls while the preferences load', () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <DashboardPinsCard preferences={null} />
      </QueryClientProvider>,
    );

    expect(screen.getByRole('list', { name: 'Cartes de la Synthèse' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Rétablir les cartes par défaut' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});
