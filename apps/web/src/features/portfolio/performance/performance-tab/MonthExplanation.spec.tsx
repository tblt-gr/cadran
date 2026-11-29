import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { performanceFixture } from '@/features/portfolio/performance/performanceFixtures';
import { MonthExplanation } from './MonthExplanation';

const api = vi.hoisted(() => ({ readPortfolioPerformance: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

describe('MonthExplanation', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('opens the real modal with a mirrored skeleton, then replaces it with the figure', async () => {
    let resolve!: (value: unknown) => void;
    api.readPortfolioPerformance.mockReturnValue(new Promise((done) => (resolve = done)));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MonthExplanation
          accountId="account-1"
          figure="gain"
          month="2026-03"
          onClose={vi.fn()}
          onSource={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Gain total' });
    const skeleton = within(dialog).getByTestId('explanation-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(within(dialog).getAllByRole('status')).toHaveLength(1);
    expect(within(dialog).getByRole('heading', { level: 3 }).textContent).toBe('Calcul');
    expect(within(dialog).getByText('Détail du calcul')).toBeTruthy();
    expect(skeleton.querySelector('details')!.hasAttribute('inert')).toBe(true);
    expect(skeleton.textContent).not.toMatch(/\d/);

    resolve({ data: performanceFixture(), response: new Response('{}', { status: 200 }) });
    await screen.findByTestId('formula');
    expect(screen.queryByTestId('explanation-skeleton')).toBeNull();
  });
});
