import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { goalEvaluation } from '@/features/goals/goal-mark/goalEvaluationFixtures';
import { DashboardMetrics } from './DashboardMetrics';

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  readGoalEvaluation: vi.fn(),
  readInterfacePreferences: vi.fn(),
  readMonthlyProjection: vi.fn(),
  saveInterfacePreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const GOAL = '00000000-0000-7000-8000-0000000000c1';
const NBSP = ' ';

function ok<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

function failure(status: number) {
  const body = { type: 'about:blank', title: 'Refus', status, code: 'goal_not_found' };
  return Promise.resolve({
    data: undefined,
    error: body,
    response: new Response(JSON.stringify(body), { status }),
  });
}

const metric = (value: string | null, assetCode: string | null, reason: string | null = null) => ({
  value,
  assetCode,
  reason,
});
const report = {
  includesUpcoming: false,
  upcomingCount: 0,
  cashIncome: metric('4320.00', 'EUR'),
  budgetExpenses: metric('2860.00', 'EUR'),
  cashSavingsRate: metric('0.338', null),
  netSavingsRate: metric(null, null, 'ZERO_CASH_INCOME'),
  budgetSurplus: metric('1460.00', 'EUR'),
};

function setup(pins: object[], { role = 'OWNER' }: { role?: 'OWNER' | 'MEMBER' } = {}) {
  api.getSession.mockReturnValue(ok({ workspace: { role } }));
  api.readInterfacePreferences.mockReturnValue(
    ok({ includeUpcoming: true, dashboardPins: pins, version: 2 }),
  );
  api.readMonthlyProjection.mockReturnValue(ok(report));
  api.saveInterfacePreferences.mockImplementation(({ body }) =>
    ok({ ...body, version: body.version + 1 }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DashboardMetrics />
    </QueryClientProvider>,
  );
}

describe('DashboardMetrics', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(cleanup);

  it('shows the pinned cards in the saved order, indicator and goal alike', async () => {
    api.readGoalEvaluation.mockReturnValue(
      ok(goalEvaluation({ goalId: GOAL, label: 'Essentiel' })),
    );
    setup([
      { kind: 'GOAL', goalId: GOAL },
      { kind: 'KPI', key: 'budgetSurplus' },
      { kind: 'KPI', key: 'cashIncome' },
    ]);

    const titles = await screen.findAllByRole('heading', { level: 2 });
    await waitFor(() =>
      expect(
        screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent),
      ).toEqual(['Essentiel', 'Excédent', 'Revenus']),
    );
    expect(titles).toHaveLength(3);
    const surplus = screen.getByRole('heading', { name: 'Excédent' }).closest('section');
    await waitFor(() => expect(surplus?.textContent).toContain(`1${' '}460,00${NBSP}€`));
  });

  it('renders a goal as achieved over target with its status and period', async () => {
    api.readGoalEvaluation.mockReturnValue(
      ok(goalEvaluation({ goalId: GOAL, label: 'Essentiel' })),
    );
    setup([{ kind: 'GOAL', goalId: GOAL }]);

    const card = (await screen.findByRole('heading', { name: 'Essentiel' })).closest('section')!;

    expect(card.textContent).toContain(`1${' '}250,00${NBSP}€ / 1${' '}200,00${NBSP}€`);
    expect(within(card).getByText('Dépassé')).toBeTruthy();
    expect(card.textContent).toContain('Mois en cours');
    expect(api.readGoalEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: GOAL } }),
    );
  });

  it.each([
    // A ceiling of 1 200 respected by 900: below the limit, yet met.
    ['met ceiling', { status: 'MET', achieved: '900.00' }, /positive/, 'Atteint'],
    ['missed ceiling', { status: 'MISSED', achieved: '1250.00' }, /negative/, 'Dépassé'],
    ['running goal', { status: 'IN_PROGRESS', achieved: '600.00' }, null, 'En cours'],
  ] as const)('colours only the achieved value of a %s', async (_, goal, tone, status) => {
    api.readGoalEvaluation.mockReturnValue(
      ok(
        goalEvaluation({
          goalId: GOAL,
          status: goal.status,
          achieved: { value: goal.achieved, assetCode: 'EUR' },
        }),
      ),
    );
    setup([{ kind: 'GOAL', goalId: GOAL }]);

    const card = (await screen.findByRole('heading', { name: 'Essentiel' })).closest('section')!;
    const figures = card.querySelector('.money')!;
    const achieved = figures.querySelector('span')!;

    expect(achieved.textContent).not.toContain('/');
    if (tone) expect(achieved.className).toMatch(tone);
    else expect(achieved.className).toBe('');
    expect(figures.className).not.toMatch(/positive|negative/);
    expect(figures.querySelectorAll('span')).toHaveLength(1);
    expect(within(card).getByText(status)).toBeTruthy();
  });

  it('names the year of a yearly goal', async () => {
    api.readGoalEvaluation.mockReturnValue(
      ok(goalEvaluation({ goalId: GOAL, label: 'Épargne', periodicity: 'YEARLY' })),
    );
    setup([{ kind: 'GOAL', goalId: GOAL }]);

    const card = (await screen.findByRole('heading', { name: 'Épargne' })).closest('section')!;

    expect(card.textContent).toContain('Année en cours');
  });

  it('shows a rate as a percentage and a null value as non calculable with its reason', async () => {
    setup([
      { kind: 'KPI', key: 'cashSavingsRate' },
      { kind: 'KPI', key: 'netSavingsRate' },
    ]);

    const rate = (await screen.findByRole('heading', { name: 'Taux d’épargne' })).closest(
      'section',
    );
    await waitFor(() => expect(rate?.textContent).toContain('33,80 %'));
    const net = screen.getByRole('heading', { name: 'Taux d’épargne net' }).closest('section');
    expect(net?.textContent).toContain('Non calculable');
    expect(net?.textContent).not.toContain('0');
  });

  it('asks for the monthly report only when an indicator is pinned', async () => {
    api.readGoalEvaluation.mockReturnValue(ok(goalEvaluation({ goalId: GOAL })));
    setup([{ kind: 'GOAL', goalId: GOAL }]);

    await screen.findByRole('heading', { name: 'Essentiel' });

    expect(api.readMonthlyProjection).not.toHaveBeenCalled();
  });

  it('shows no card and a hint linking to the settings when nothing is pinned', async () => {
    setup([]);

    const link = await screen.findByRole('link', { name: 'Choisir les cartes' });

    expect(link.getAttribute('href')).toBe('/parameters/interface');
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(api.readMonthlyProjection).not.toHaveBeenCalled();
  });

  it('marks a deleted goal unavailable and lets the owner remove it', async () => {
    api.readGoalEvaluation.mockReturnValue(failure(404));
    setup([
      { kind: 'GOAL', goalId: GOAL },
      { kind: 'KPI', key: 'cashIncome' },
    ]);

    expect(await screen.findByText('Objectif indisponible')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer' }));

    await waitFor(() =>
      expect(api.saveInterfacePreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            includeUpcoming: true,
            dashboardPins: [{ kind: 'KPI', key: 'cashIncome' }],
            version: 2,
          },
        }),
      ),
    );
  });

  it('offers no removal to a member', async () => {
    api.readGoalEvaluation.mockReturnValue(failure(404));
    setup([{ kind: 'GOAL', goalId: GOAL }], { role: 'MEMBER' });

    expect(await screen.findByText('Objectif indisponible')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull();
  });

  it('keeps the other cards when one goal read fails, with a retry on that card', async () => {
    api.readGoalEvaluation
      .mockReturnValueOnce(failure(500))
      .mockReturnValue(ok(goalEvaluation({ goalId: GOAL, label: 'Essentiel' })));
    setup([
      { kind: 'GOAL', goalId: GOAL },
      { kind: 'KPI', key: 'cashIncome' },
    ]);

    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    expect(await screen.findByRole('heading', { name: 'Revenus' })).toBeTruthy();
    fireEvent.click(retry);

    expect(await screen.findByRole('heading', { name: 'Essentiel' })).toBeTruthy();
  });

  it('shows three card skeletons announced once while the preferences load', async () => {
    api.getSession.mockReturnValue(new Promise(() => undefined));
    api.readInterfacePreferences.mockReturnValue(new Promise(() => undefined));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <DashboardMetrics />
      </QueryClientProvider>,
    );

    expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(3);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(
      screen.getAllByRole('heading', { level: 2 }).every((title) => title.textContent === ''),
    ).toBe(true);
  });

  it('says the cards could not be read, with a retry', async () => {
    api.getSession.mockReturnValue(ok({ workspace: { role: 'OWNER' } }));
    api.readInterfacePreferences
      .mockReturnValueOnce(failure(500))
      .mockReturnValue(ok({ includeUpcoming: true, dashboardPins: [], version: 0 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <DashboardMetrics />
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByRole('link', { name: 'Choisir les cartes' })).toBeTruthy();
  });
});
