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

const category = (
  id: string,
  label: string,
  parentId: string | null,
  archivedAt: string | null = null,
) => ({ id, label, parentId, archivedAt, sortOrder: 1, effectiveColor: null, effectiveIcon: null });

function renderModal(representedCategoryIds: string[] | null) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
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
        category('home', 'Maison', null),
        category('rent', 'Loyer', 'home'),
        category('food', 'Courses', null),
        category('archived', 'Ancienne', null, '2026-01-01T00:00:00Z'),
        category('gone', 'Abandonnée', null, '2026-01-01T00:00:00Z'),
      ],
      total: 5,
    }),
  );
  api.saveMonthlyRecapPreferences.mockResolvedValue(ok({ ...preferences, version: 5 }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RecapPreferencesModal', () => {
  it('draws the tree skeleton, then offers a retry when the categories fail', async () => {
    api.listCategories.mockResolvedValueOnce({ error: {}, response: { ok: false, status: 500 } });
    renderModal(null);

    expect(document.querySelector('input[type="checkbox"] ~ [data-skeleton]')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByLabelText('Courses')).toBeTruthy();
  });

  it('lists only the categories represented in the month it is opened from', async () => {
    renderModal(['food']);

    expect(await screen.findByLabelText('Courses')).toBeTruthy();
    expect(screen.queryByLabelText('Maison › Loyer')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Ancienne').checked).toBe(true);
    expect(api.listCategories).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ includeArchived: true }) }),
    );
  });

  it('shows the parent of a represented category as a disabled row', async () => {
    renderModal(['rent']);

    expect((await screen.findByLabelText<HTMLInputElement>('Maison › Loyer')).disabled).toBe(false);
    expect(screen.getByLabelText<HTMLInputElement>('Maison').disabled).toBe(true);
  });

  it('lists every non-archived category outside a month and keeps the hidden choices', async () => {
    renderModal(null);

    expect((await screen.findByLabelText<HTMLInputElement>('Maison › Loyer')).checked).toBe(true);
    expect(screen.queryByLabelText('Abandonnée')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Courses').checked).toBe(false);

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
