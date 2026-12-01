import { expect, test, type Page } from '@playwright/test';
import { auditAccessibility } from './support/a11y';
import { auditLayout } from './support/audit';
import { settled, uniqueLabel } from './support/page';
import { ownerStorageState } from './support/session';

async function openCreation(page: Page) {
  await page.goto('/transactions/categories');
  await settled(page);
  await page.getByRole('button', { name: 'Nouvelle catégorie' }).click();
  return page.getByRole('dialog', { name: 'Nouvelle catégorie' });
}

test('creates a coloured category with an icon from both tabs with the keyboard only', async ({
  page,
}) => {
  const label = uniqueLabel('E2E apparence');
  const dialog = await openCreation(page);
  const name = dialog.getByRole('textbox', { name: 'Libellé' });
  await expect(name).toBeFocused();
  await page.keyboard.type(label);

  const general = dialog.getByRole('tab', { name: 'Général' });
  for (let count = 0; count < 10; count++) {
    if (await general.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Shift+Tab');
  }
  await expect(general).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('tab', { name: 'Apparence' })).toBeFocused();

  // Into the colour group on its checked radio, then one arrow to the first swatch.
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('radio', { name: 'Sans couleur' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('radio', { name: 'Rouge' })).toBeChecked();
  // Search, then the icon group.
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('searchbox')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('radio', { name: 'Sans icône' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('radio', { name: 'Couverts' })).toBeChecked();
  await expect(dialog.getByRole('status', { name: 'Aperçu de la catégorie' })).toContainText(
    '#E5484D · Couverts',
  );

  const save = dialog.getByRole('button', { name: 'Enregistrer' });
  await page.keyboard.press('Tab');
  await expect(save).toBeFocused();
  const request = page.waitForRequest(
    (candidate) => candidate.method() === 'POST' && candidate.url().endsWith('/api/v1/categories'),
  );
  await page.keyboard.press('Enter');
  expect((await request).postDataJSON()).toMatchObject({
    label,
    color: '#E5484D',
    icon: 'utensils',
  });
  await expect(dialog).toBeHidden();
});

test('keeps the Appearance tab accessible and touch sized at 360px', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL ?? 'https://localhost:8443',
    ignoreHTTPSErrors: true,
    storageState: ownerStorageState,
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const dialog = await openCreation(page);
    await dialog.getByRole('tab', { name: 'Apparence' }).click();
    // The custom choice also shows the native control and the hex field.
    await dialog.getByText('Couleur personnalisée', { exact: true }).click();
    await expect(dialog.getByRole('textbox', { name: 'Code couleur' })).toBeVisible();
    await dialog.evaluate((element) => element.setAttribute('data-touch-audit', ''));
    expect(await auditLayout(page, true, '[data-touch-audit]')).toEqual([]);
    await expect(dialog.getByRole('status', { name: 'Aperçu de la catégorie' })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeInViewport();
    await auditAccessibility(page);
  } finally {
    await context.close();
  }
});
