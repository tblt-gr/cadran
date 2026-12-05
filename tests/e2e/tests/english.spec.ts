import { apiPut } from './support/api';
import { withContext } from './support/context';
import { settled } from './support/page';
import { ownerCredentials } from './support/session';
import { expect, test } from './support/test';

const preferencesUrl = '/api/v1/interface-preferences';

test('sign in, dashboard, monthly budget and settings read in English', async ({ browser }) => {
  test.slow();
  const { email, password } = ownerCredentials();
  // A new device: no session and no mirrored choice, so the browser language decides.
  const device = { storageState: { cookies: [], origins: [] }, locale: 'en-US' };

  await withContext(browser, device, async (page) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    // Signed in, the stored language wins over the browser's: the demo workspace keeps French.
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    try {
      await page.goto('/parameters/interface');
      await settled(page);
      await page.getByRole('combobox', { name: 'Langue' }).selectOption('en');
      await expect(page.getByRole('status').filter({ hasText: 'has been saved' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('region', { name: 'General' })).toBeVisible();

      await page.goto('/');
      await settled(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Summary' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Net worth' })).toBeVisible();

      const now = new Date();
      await page.goto(
        `/budget/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`,
      );
      await settled(page);
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toContainText(
        String(now.getFullYear()),
      );

      // The choice survives a reload.
      await page.reload();
      await settled(page);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    } finally {
      const current = await (await page.request.get(preferencesUrl)).json();
      const restored = await apiPut(page.request, preferencesUrl, { ...current, language: 'fr' });
      expect(restored.ok()).toBe(true);
    }
  });
});
