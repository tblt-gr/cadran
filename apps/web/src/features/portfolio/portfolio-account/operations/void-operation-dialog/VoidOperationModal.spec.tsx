import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { operationFixture } from '@/features/portfolio/portfolio-account/operations/operations-table/operationFixtures';
import { VoidOperationModal } from './VoidOperationModal';

const api = vi.hoisted(() => ({ voidPortfolioOperation: vi.fn() }));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('refreshes the day, the lots and the account once an operation is voided', async () => {
  api.voidPortfolioOperation.mockResolvedValue({ data: {}, response: new Response('{}') });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const operation = operationFixture({ id: 'buy-1', type: 'BUY' });
  const families = ['portfolio-operation-day', 'portfolio-position-lots', 'account'];
  for (const family of families) client.setQueryData([family, operation.accountId], {});
  render(
    <QueryClientProvider client={client}>
      <VoidOperationModal onClose={vi.fn()} onStale={vi.fn()} operation={operation} />
    </QueryClientProvider>,
  );

  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Saisie en double' } });
  fireEvent.click(screen.getByRole('button', { name: 'Annuler l’opération' }));

  await waitFor(() => {
    for (const family of families)
      expect(client.getQueryState([family, operation.accountId])?.isInvalidated, family).toBe(true);
  });
});
