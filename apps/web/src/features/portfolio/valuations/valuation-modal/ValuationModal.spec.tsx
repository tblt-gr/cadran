import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ValuationModal } from './ValuationModal';

const api = vi.hoisted(() => ({ recordPortfolioValuation: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
vi.mock('@/features/auth/withCsrfRetry', () => ({
  withCsrfRetry: (request: () => unknown) => request(),
}));
vi.mock('@/features/portfolio/valuations/useValuations', () => ({
  useValuationDraft: () => ({ data: { currentValuation: null, positions: [] } }),
}));
vi.mock('./ValuationForm', () => ({
  ValuationForm: ({ onSubmit }: { onSubmit: (request: unknown) => void }) => (
    <>
      {['100', '200'].map((cash) => (
        <button key={cash} onClick={() => onSubmit({ cash })} type="button">
          {cash}
        </button>
      ))}
    </>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ValuationModal replay', () => {
  it('reuses the first key when an edit is reverted before resubmitting', async () => {
    api.recordPortfolioValuation.mockRejectedValue(new TypeError('offline'));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ValuationModal
          account={{ id: 'acc-1', assetCode: 'EUR' }}
          initialDate="2026-03-10"
          onClose={vi.fn()}
          onSaved={vi.fn()}
          onStale={vi.fn()}
          today="2026-03-10"
        />
      </QueryClientProvider>,
    );

    for (const [index, cash] of ['100', '200', '100'].entries()) {
      fireEvent.click(screen.getByRole('button', { name: cash }));
      await waitFor(() => expect(api.recordPortfolioValuation).toHaveBeenCalledTimes(index + 1));
    }

    const keys = api.recordPortfolioValuation.mock.calls.map(
      ([options]) => options.headers['Idempotency-Key'],
    );
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
  });
});
