import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { operationFixture } from '@/features/portfolio/portfolio-account/operations/operations-table/operationFixtures';
import { useDayOperations } from './useDayOperations';

const api = vi.hoisted(() => ({ listPortfolioOperations: vi.fn() }));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const operation = (sequence: number) => operationFixture({ id: `operation-${sequence}`, sequence });

function page(sequences: number[], total: number) {
  return Promise.resolve({
    data: { items: sequences.map(operation), page: 1, pageSize: 100, total },
    response: new Response('{}', { status: 200 }),
  });
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useDayOperations('account-1', '2026-03-01'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('useDayOperations', () => {
  it('merges two pages and sorts them by sequence', async () => {
    api.listPortfolioOperations
      .mockImplementationOnce(() => page([3, 1], 3))
      .mockImplementationOnce(() => page([2], 3));
    const { result } = setup();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.map((item) => item.sequence)).toEqual([1, 2, 3]);
    expect(api.listPortfolioOperations).toHaveBeenCalledTimes(2);
  });

  it('fails after exactly two calls when a page comes back empty below the total', async () => {
    api.listPortfolioOperations
      .mockImplementationOnce(() => page([1], 150))
      .mockImplementation(() => page([], 150));
    const { result } = setup();

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error?.message).toBe('The operation day listing is incomplete.');
    expect(result.current.data).toBeUndefined();
    expect(api.listPortfolioOperations).toHaveBeenCalledTimes(2);
  });

  it('stops after 100 calls when the total is never reached', async () => {
    api.listPortfolioOperations.mockImplementation(() => page([1], 1_000_000));
    const { result } = setup();

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error?.message).toBe('The operation day listing is incomplete.');
    expect(api.listPortfolioOperations).toHaveBeenCalledTimes(100);
  });
});
