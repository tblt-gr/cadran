import type { Locator } from '@playwright/test';
import { expect, test } from './support/test';
import { settled } from './support/page';

for (const width of [360, 768, 1440]) {
  test.describe(`interface polish at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 1024 });

    test('keeps search, filters and bulk editing together without moving the list', async ({
      page,
    }) => {
      await page.goto('/budget/transactions');
      await settled(page);
      const search = page.getByRole('searchbox').locator('..');
      const edit = page.getByRole('button', { name: 'Sélectionner', exact: true });
      const filters = page.getByRole('button', { name: /^Filtres/ });
      const boxes = await Promise.all(
        [search, filters, edit].map((control) => control.boundingBox()),
      );
      expect(boxes.every(Boolean)).toBe(true);
      expect(
        Math.max(...boxes.map((box) => box!.y)) - Math.min(...boxes.map((box) => box!.y)),
      ).toBeLessThanOrEqual(4);
      await edit.click();
      await expect(
        page.getByRole('checkbox', { name: 'Sélectionner les mouvements chargés' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Quitter la sélection', exact: true }).click();
      await expect(
        page.getByRole('checkbox', { name: 'Sélectionner les mouvements chargés' }),
      ).toHaveCount(0);
    });

    test('keeps the year beside the scrollable months and route focus off the page chrome', async ({
      page,
    }) => {
      await page.goto('/budget');
      await settled(page);
      const year = await page.getByRole('combobox', { name: 'Année', exact: true }).boundingBox();
      const months = await page
        .getByRole('navigation', { name: 'Mois du budget', exact: true })
        .boundingBox();
      expect(year).not.toBeNull();
      expect(months).not.toBeNull();
      expect(Math.abs(year!.y - months!.y)).toBeLessThanOrEqual(8);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('outline-style', 'none');
    });

    test('keeps long-form actions visible while the recurrence fields scroll', async ({ page }) => {
      await page.goto('/budget/recurrences');
      await settled(page);
      await page.getByRole('button', { name: 'Nouvelle récurrence', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      const actions = dialog.locator('[data-modal-actions]');
      await expect(actions).toBeInViewport({ ratio: 1 });
      const fields = dialog.getByRole('textbox');
      await fields.first().focus();
      await expect(fields.first()).toBeInViewport();
      await expect(actions).toBeInViewport({ ratio: 1 });
      await fields.last().focus();
      await expect(fields.last()).toBeInViewport();
      await expect(actions).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    });

    test('keeps transaction save visible while its fields scroll independently', async ({
      page,
    }) => {
      await page.goto('/budget/transactions');
      await settled(page);
      await page.getByRole('button', { name: 'Nouvelle transaction', exact: true }).click();
      const dialog = page.getByRole('dialog');
      const save = dialog.getByRole('button', { name: 'Enregistrer', exact: true });
      await expect(save).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('combobox', { name: 'Libellé', exact: true }).focus();
      await expect(save).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('combobox', { name: 'Catégorie', exact: true }).focus();
      await expect(save).toBeInViewport({ ratio: 1 });
      const form = dialog.locator('form');
      expect(await save.evaluate((button) => (button as HTMLButtonElement).form !== null)).toBe(
        true,
      );
      await expect(form).toHaveCount(1);
    });
  });
}

test('investment totals form a readable two-column summary on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/investments');
  await settled(page);
  const value = await page
    .getByRole('heading', { name: 'Valeur des titres', exact: true })
    .boundingBox();
  const gain = await page
    .getByRole('heading', { name: 'Plus-value latente', exact: true })
    .boundingBox();
  expect(value).not.toBeNull();
  expect(gain).not.toBeNull();
  expect(Math.abs(value!.y - gain!.y)).toBeLessThanOrEqual(1);
  expect(gain!.x).toBeGreaterThan(value!.x + value!.width);
});

test('keeps desktop movements on one scan line with their account and category', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/budget/transactions');
  await settled(page);
  const row = page.locator('li[data-state="BOOKED"]').first();
  // Located by the text the row shows, so that its markup stays free to change.
  const centre = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return box.y + box.height / 2;
  };
  const boxes = {
    height: (await row.boundingBox())!.height,
    primaryCenter: await centre(row.getByRole('button', { name: /^Consulter la transaction/ })),
    amountCenter: await centre(row.getByRole('img', { name: /^(Entrée|Sortie) de / })),
    metaCenter: await centre(row.getByText(/Compte courant|Livret A/).first()),
  };
  expect(boxes.height).toBeLessThan(80);
  expect(Math.abs(boxes.primaryCenter - boxes.amountCenter)).toBeLessThan(2);
  expect(Math.abs(boxes.primaryCenter - boxes.metaCenter)).toBeLessThan(2);
});

test('keeps reduced-motion dialogs immediate and preserves their keyboard return path', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/budget/transactions');
  await settled(page);
  const create = page.getByRole('button', { name: 'Nouvelle transaction', exact: true });
  await create.click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle transaction', exact: true });
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration)),
  ).toBeLessThanOrEqual(0.001);
  await expect(dialog.getByRole('button', { name: 'Enregistrer', exact: true })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();
});
