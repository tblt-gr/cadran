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
      const card = page.getByRole('region', { name: 'Synthèse', exact: true });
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

  test('draws no pin button in the monthly flows summary, desktop and 360px', async ({ page }) => {
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/budget');
      await settled(page);
      await expect(page.getByRole('heading', { name: 'Synthèse des flux' })).toBeVisible();
      await expect(page.locator('button[aria-label$="la Synthèse : Excédent"]')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Épingler sur la Synthèse/ })).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
  });

  test('reorders a pinned card by dragging its handle', async ({ page }) => {
    try {
      await page.goto('/parameters/interface');
      await settled(page);
      const card = page.getByRole('region', { name: 'Synthèse', exact: true });
      const handle = card.getByRole('button', { name: 'Déplacer la carte : Revenus' });
      const target = card.getByRole('listitem').nth(1);
      // Both rows must sit inside the viewport: the mouse cannot move outside it.
      await card.getByRole('listitem').nth(2).scrollIntoViewIfNeeded();
      const [from, to] = await Promise.all([handle.boundingBox(), target.boundingBox()]);
      await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
      await page.mouse.down();
      await page.mouse.move(from!.x + from!.width / 2, to!.y + to!.height * 0.8, { steps: 8 });
      await expect(card.locator('[data-drop-after]')).toHaveCount(1);
      await page.mouse.up();
      await expect(page.getByRole('status').filter({ hasText: 'enregistrée' })).toBeVisible();
      await expect(card.getByRole('listitem').nth(1)).toContainText('Revenus');

      await navigateTo(page, 'Synthèse');
      const [a, b] = await Promise.all([
        page.getByRole('region', { name: 'Dépenses' }).boundingBox(),
        page.getByRole('region', { name: 'Revenus' }).boundingBox(),
      ]);
      expect(a!.x).toBeLessThan(b!.x);
    } finally {
      await restoreDefaults(page);
    }
  });
});
