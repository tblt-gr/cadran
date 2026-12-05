import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { RecapPreferencesModal } from './RecapPreferencesModal';

const api = vi.hoisted(() => ({
  listCategories: vi.fn(),
  saveMonthlyRecapPreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } });
const preferences = {
  visibleCategoryIds: ['rent', 'archived'],
  visibleAxes: ['FIXED' as const],
  version: 4,
};

function renderModal(representedCategoryIds: string[] | null) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RecapPreferencesModal
        close={vi.fn()}
        onReload={vi.fn()}
        preferences={preferences}
        representedCategoryIds={representedCategoryIds}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.listCategories.mockResolvedValue(
    ok({
      items: [
        { id: 'rent', label: 'Loyer' },
        { id: 'food', label: 'Courses' },
      ],
      total: 2,
    }),
  );
  api.saveMonthlyRecapPreferences.mockResolvedValue(ok({ ...preferences, version: 5 }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RecapPreferencesModal', () => {
  it('lists only the categories represented in the month it is opened from', async () => {
    renderModal(['food']);

    expect(await screen.findByLabelText('Courses')).toBeTruthy();
    expect(screen.queryByLabelText('Loyer')).toBeNull();
    expect(api.listCategories).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ includeArchived: true }) }),
    );
  });

  it('lists every non-archived category outside a month and keeps the hidden choices', async () => {
    renderModal(null);

    expect((await screen.findByLabelText<HTMLInputElement>('Loyer')).checked).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>('Courses').checked).toBe(false);
    expect(api.listCategories).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ includeArchived: false }) }),
    );

    fireEvent.click(screen.getByLabelText('Courses'));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() =>
      expect(api.saveMonthlyRecapPreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            visibleCategoryIds: ['rent', 'archived', 'food'],
            visibleAxes: ['FIXED'],
            version: 4,
          },
        }),
      ),
    );
  });
});
