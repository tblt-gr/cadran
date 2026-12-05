import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { goalPin, indicatorPin, PINNABLE_INDICATORS } from '@/features/pins/dashboardPins';
import { PinToggle, PinTogglePlaceholder } from './PinToggle';

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  readInterfacePreferences: vi.fn(),
  saveInterfacePreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const GOAL = '00000000-0000-7000-8000-0000000000c1';
const defaults = [indicatorPin('cashIncome'), indicatorPin('budgetExpenses')];

function ok<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

function setup(pins: ReturnType<typeof indicatorPin>[], role: 'OWNER' | 'MEMBER' = 'OWNER') {
  api.getSession.mockReturnValue(ok({ workspace: { role } }));
  api.readInterfacePreferences.mockReturnValue(
    ok({ includeUpcoming: true, dashboardPins: pins, version: 4 }),
  );
  api.saveInterfacePreferences.mockImplementation(({ body }) =>
    ok({ ...body, version: body.version + 1 }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PinToggle label="Revenus" pin={indicatorPin('cashIncome')} />
      <PinToggle label="Objectif" pin={goalPin(GOAL)} />
    </QueryClientProvider>,
  );
}

describe('PinToggle', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(cleanup);

  it('shows a pinned card as pressed and an unpinned one as not pressed', async () => {
    setup(defaults);

    const pinned = await screen.findByRole('button', { name: 'Retirer de la Synthèse : Revenus' });
    expect(pinned.getAttribute('aria-pressed')).toBe('true');
    const free = screen.getByRole('button', { name: 'Épingler sur la Synthèse : Objectif' });
    expect(free.getAttribute('aria-pressed')).toBe('false');
  });

  it('is drawn as a ghost toggle, loaded or still loading', async () => {
    setup(defaults);
    render(<PinTogglePlaceholder />);

    const loaded = await screen.findByRole('button', { name: /Retirer de la Synthèse/ });
    const placeholder = screen.getByRole('button', { name: 'Épingler sur la Synthèse' });
    for (const button of [loaded, placeholder]) {
      expect(button.classList.contains('icon-ghost')).toBe(true);
      expect(button.classList.contains('icon-button')).toBe(false);
    }
  });

  it('saves at once with the stored version, appending a new card last', async () => {
    setup(defaults);

    fireEvent.click(await screen.findByRole('button', { name: /Épingler sur la Synthèse/ }));

    await waitFor(() =>
      expect(api.saveInterfacePreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            includeUpcoming: true,
            dashboardPins: [...defaults, goalPin(GOAL)],
            version: 4,
          },
        }),
      ),
    );
    expect(
      await screen.findByRole('button', { name: /Retirer de la Synthèse : Objectif/ }),
    ).toBeTruthy();
  });

  it('unpins a card without touching the order of the others', async () => {
    setup([...defaults, goalPin(GOAL)]);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Retirer de la Synthèse : Revenus' }),
    );

    await waitFor(() =>
      expect(api.saveInterfacePreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            dashboardPins: [indicatorPin('budgetExpenses'), goalPin(GOAL)],
          }),
        }),
      ),
    );
  });

  it('explains why an unpinned card cannot be added once eight are pinned', async () => {
    setup(PINNABLE_INDICATORS.slice(1, 9).map(indicatorPin));

    const toggle = await screen.findByRole('button', {
      name: 'Épingler sur la Synthèse : Revenus',
    });

    expect((toggle as HTMLButtonElement).disabled).toBe(true);
    const description = document.getElementById(toggle.getAttribute('aria-describedby') ?? '');
    expect(description?.textContent).toContain('Huit cartes');
  });

  it('is offered to the owner only', async () => {
    setup(defaults, 'MEMBER');

    await waitFor(() => expect(api.readInterfacePreferences).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
