import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRecordAccountBalance } from './useRecordAccountBalance';

const api = vi.hoisted(() => ({ recordAccountBalance: vi.fn() }));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const keys = [
    ['account', 'a1'],
    ['account-balances', 'a1'],
    ['accounts'],
    ['net-worth'],
  ] as const;
  for (const key of keys) client.setQueryData(key, {});
  const onRecorded = vi.fn();
  const { result } = renderHook(() => useRecordAccountBalance(onRecorded), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const invalidated = () =>
    keys.filter((key) => client.getQueryState(key)?.isInvalidated).map(([family]) => family);
  const record = () =>
    act(async () => {
      await result.current.mutateAsync({ accountId: 'a1', body: {} as never }).catch(() => null);
    });
  return { invalidated, onRecorded, record };
}

function refused(type: string) {
  return { error: { type }, response: new Response('{}', { status: 409 }) };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useRecordAccountBalance', () => {
  it('refreshes every ledger read once the balance is recorded', async () => {
    api.recordAccountBalance.mockResolvedValue({
      data: {},
      response: new Response('{}', { status: 201 }),
    });
    const { invalidated, onRecorded, record } = setup();

    await record();

    expect(onRecorded).toHaveBeenCalledOnce();
    expect(invalidated()).toEqual(['account', 'account-balances', 'accounts', 'net-worth']);
  });

  it.each(['/problems/stale-version', '/problems/account-archived'])(
    'rereads that account after the refusal %s',
    async (type) => {
      api.recordAccountBalance.mockResolvedValue(refused(type));
      const { invalidated, onRecorded, record } = setup();

      await record();

      expect(onRecorded).not.toHaveBeenCalled();
      expect(invalidated()).toEqual(['account', 'account-balances', 'accounts']);
    },
  );
});
