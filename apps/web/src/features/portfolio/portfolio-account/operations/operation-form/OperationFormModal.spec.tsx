import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { OperationFormModal } from './OperationFormModal';

const api = vi.hoisted(() => ({ recordPortfolioOperation: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
vi.mock('@/features/auth/withCsrfRetry', () => ({
  withCsrfRetry: (request: () => unknown) => request(),
}));
vi.mock('./OperationForm', () => ({
  OperationForm: ({ onSubmit }: { onSubmit: (request: unknown, reason: null) => void }) => (
    <>
      {['5', '6'].map((quantity) => (
        <button key={quantity} onClick={() => onSubmit({ quantity }, null)} type="button">
          {quantity}
        </button>
      ))}
    </>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('OperationFormModal replay', () => {
  it('reuses the first key when an edit is reverted before resubmitting', async () => {
    api.recordPortfolioOperation.mockRejectedValue(new TypeError('offline'));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OperationFormModal
          account={{ id: 'acc-1', assetCode: 'EUR' }}
          onClose={vi.fn()}
          onSaved={vi.fn()}
          onStale={vi.fn()}
          today="2026-03-10"
        />
      </QueryClientProvider>,
    );

    for (const [index, quantity] of ['5', '6', '5'].entries()) {
      fireEvent.click(screen.getByRole('button', { name: quantity }));
      await waitFor(() => expect(api.recordPortfolioOperation).toHaveBeenCalledTimes(index + 1));
    }

    const keys = api.recordPortfolioOperation.mock.calls.map(
      ([options]) => options.headers['Idempotency-Key'],
    );
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
  });
});
