import { createQueryClient } from '@/lib/queryClient';
import { expect, it, vi } from 'vitest';
import { invalidateAccountBalances } from './invalidateAccountBalances';

it('refreshes the month bounds a movement write can move', async () => {
  const client = createQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();

  await invalidateAccountBalances(client);

  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['monthly-bounds'] });
});

it('refreshes the goal evaluations a transaction write can move', async () => {
  const client = createQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();

  await invalidateAccountBalances(client);

  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['goal-evaluations'] });
});
