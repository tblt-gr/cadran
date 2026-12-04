import { expect, test } from './support/test';
import { navigateTo, settled } from './support/page';

const DEFAULT_ORDER = ['Revenus', 'Dépenses', 'Taux d’épargne'];

async function restoreDefaults(page: import('@playwright/test').Page) {
  await page.goto('/parameters/interface');
  await settled(page);
  await page.getByRole('button', { name: 'Rétablir les cartes par défaut' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'enregistrée' })).toBeVisible();
}

test.describe('dashboard summary cards', () => {
  test.setTimeout(60_000);

  test('reorders, removes and restores the cards from the interface settings', async ({ page }) => {
    await page.goto('/');
    await settled(page);
    for (const title of DEFAULT_ORDER) {
      await expect(page.getByRole('region', { name: title })).toBeVisible();
    }

    try {
      await page.goto('/parameters/interface');
      await settled(page);
      const card = page.getByRole('region', { name: 'Cartes de la Synthèse' });
      await card.getByRole('button', { name: 'Descendre la carte : Revenus' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'enregistrée' })).toBeVisible();
      await card.getByRole('button', { name: 'Retirer la carte : Taux d’épargne' }).click();
      await expect(card.getByRole('listitem')).toHaveCount(2);

      await navigateTo(page, 'Synthèse');
      await expect(page.getByRole('region', { name: 'Taux d’épargne' })).toHaveCount(0);
      const first = page.getByRole('region', { name: 'Dépenses' });
      const second = page.getByRole('region', { name: 'Revenus' });
      const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()]);
      expect(a!.x).toBeLessThan(b!.x);
    } finally {
      await restoreDefaults(page);
    }

    await page.goto('/');
    await settled(page);
    for (const title of DEFAULT_ORDER) {
      await expect(page.getByRole('region', { name: title })).toBeVisible();
    }
  });

  test('pins an indicator from the monthly flows summary and keeps the toggle usable at 360px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    try {
      await page.goto('/budget');
      await settled(page);
      const toggle = page.getByRole('button', {
        name: 'Épingler sur la Synthèse : Excédent',
      });
      // The toggle exists once the preferences are read; on a phone its group starts folded.
      await expect(page.locator('button[aria-label$="la Synthèse : Excédent"]')).toHaveCount(1);
      const group = page.locator('details', { hasText: 'Flux du mois' }).first();
      if ((await group.getAttribute('open')) === null) {
        await group.locator('summary').click();
      }
      await toggle.scrollIntoViewIfNeeded();
      await toggle.click();
      await expect(
        page.getByRole('button', { name: 'Retirer de la Synthèse : Excédent' }),
      ).toHaveAttribute('aria-pressed', 'true');

      await page.goto('/');
      await settled(page);
      await expect(page.getByRole('region', { name: 'Excédent' })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    } finally {
      await restoreDefaults(page);
    }
  });
});
