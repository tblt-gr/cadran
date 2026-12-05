import type { InterfacePreferences } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  useShownInterfacePreferences,
  useUpdateInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';
import i18n, { setLanguage } from '@/i18n';
import { LanguageSetting } from './LanguageSetting';
import { useStoredLanguage } from './useStoredLanguage';

const api = vi.hoisted(() => ({
  readInterfacePreferences: vi.fn(),
  saveInterfacePreferences: vi.fn(),
}));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const stored = { language: 'fr', version: 1 } as InterfacePreferences;

function answer(status: number, data: unknown) {
  const response = new Response('{}', { status });
  return Promise.resolve(status < 400 ? { data, response } : { error: data, response });
}

function Harness() {
  useStoredLanguage();
  const save = useUpdateInterfacePreferences();
  const shown = useShownInterfacePreferences();
  return <LanguageSetting onChange={save.mutate} preferences={shown ?? null} />;
}

function renderHarness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  );
  return { invalidate };
}

const select = () => screen.getByRole<HTMLSelectElement>('combobox');
const loaded = () => waitFor(() => expect(select().disabled).toBe(false));

afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  await setLanguage('fr');
  window.localStorage.clear();
});

describe('useStoredLanguage', () => {
  it('applies the server language over the mirror and rewrites it', async () => {
    window.localStorage.setItem('cadran.language', 'fr');
    api.readInterfacePreferences.mockReturnValue(answer(200, { ...stored, language: 'en' }));
    const { invalidate } = renderHarness();

    await waitFor(() => expect(i18n.language).toBe('en'));
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('cadran.language')).toBe('en');
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['monthly-flow'] }));
  });

  it('switches at once on a choice, before the server answers', async () => {
    api.readInterfacePreferences.mockReturnValue(answer(200, stored));
    api.saveInterfacePreferences.mockReturnValue(new Promise(() => {}));
    renderHarness();
    await loaded();

    fireEvent.change(select(), { target: { value: 'en' } });

    await waitFor(() => expect(i18n.language).toBe('en'));
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeTruthy();
  });

  it.each([409, 500])(
    'returns to the previous language when the save answers %i',
    async (status) => {
      api.readInterfacePreferences.mockReturnValue(answer(200, stored));
      api.saveInterfacePreferences.mockReturnValue(answer(status, { status }));
      renderHarness();
      await loaded();

      fireEvent.change(select(), { target: { value: 'en' } });

      await waitFor(() => expect(api.saveInterfacePreferences).toHaveBeenCalled());
      await waitFor(() => expect(select().value).toBe('fr'));
      await waitFor(() => expect(i18n.language).toBe('fr'));
      expect(window.localStorage.getItem('cadran.language')).toBe('fr');
    },
  );
});
