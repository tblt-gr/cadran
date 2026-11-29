import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionQueryKey } from './useSession';
import { useWorkspaceToday } from './useWorkspaceToday';

function renderToday(timeZone: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  if (timeZone !== null) client.setQueryData(sessionQueryKey, { workspace: { timeZone } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  return renderHook(() => useWorkspaceToday(), { wrapper }).result.current;
}

describe('useWorkspaceToday', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-24T23:30:00Z'));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('reads the day of the time zone of the session workspace', () => {
    expect(renderToday('Pacific/Auckland')).toBe('2026-11-25');
    expect(renderToday('America/Los_Angeles')).toBe('2026-11-24');
  });

  it('falls back to UTC while no session is known', () => {
    expect(renderToday(null)).toBe('2026-11-24');
  });
});
