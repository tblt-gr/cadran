import type { Account } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAccountActionModals } from './useAccountActionModals';

const api = vi.hoisted(() => ({ archiveAccount: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
vi.mock('@/features/auth/withCsrfRetry', () => ({
  withCsrfRetry: (request: () => unknown) => request(),
}));

const account = { id: 'a1', version: 3 } as Account;

function setup() {
  const client = new QueryClient();
  return renderHook(() => useAccountActionModals(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

describe('useAccountActionModals', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('opens and closes each dialog', () => {
    const { result } = setup();

    act(() => result.current.openEditor('create'));
    expect(result.current.modalProps.editor).toBe('create');
    act(() => result.current.modalProps.closeEditor());
    expect(result.current.modalProps.editor).toBeNull();

    act(() => result.current.openArchive(account));
    expect(result.current.modalProps.archiving).toBe(account);
    act(() => result.current.modalProps.closeArchive());
    expect(result.current.modalProps.archiving).toBeNull();

    act(() => result.current.openRecording(account));
    expect(result.current.modalProps.recording).toBe(account);
    act(() => result.current.modalProps.closeRecording());
    expect(result.current.modalProps.recording).toBeNull();
  });

  it('keeps one toast at a time, cleared by the next dialog', () => {
    const { result } = setup();

    act(() => result.current.openRecording(account));
    act(() => result.current.modalProps.onRecorded());
    expect(result.current.toast).toBe('recorded');
    expect(result.current.recording).toBeNull();

    act(() => result.current.openEditor(account));
    expect(result.current.toast).toBeNull();
  });

  it('closes the archive dialog and reports it once the server accepts', async () => {
    api.archiveAccount.mockResolvedValue({
      data: account,
      response: new Response('{}', { status: 200 }),
    });
    const { result } = setup();
    act(() => result.current.openArchive(account));

    act(() => result.current.modalProps.archive.mutate(account));

    await waitFor(() => expect(result.current.toast).toBe('archived'));
    expect(result.current.archiving).toBeNull();
  });
});
