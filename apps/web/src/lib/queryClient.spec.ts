import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/queryClient';

describe('createQueryClient', () => {
  it('does not retry a query by default', () => {
    expect(createQueryClient().getDefaultOptions().queries?.retry).toBe(false);
  });

  it('runs a rejecting query function exactly once', async () => {
    const queryFn = vi.fn(async () => {
      throw new Error('refused');
    });

    await expect(createQueryClient().fetchQuery({ queryKey: ['x'], queryFn })).rejects.toThrow(
      'refused',
    );
    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});
