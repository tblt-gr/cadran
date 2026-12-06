import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { auditAccessibility } from './support/a11y';
import { movementRows, selectAccount, settled, uniqueLabel } from './support/page';

async function openCreation(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Nouvelle transaction', exact: true }).click();

  return page.getByRole('dialog', { name: 'Nouvelle transaction' });
}

test.use({ viewport: { width: 360, height: 740 } });

test('a previous label prefills the next entry by keyboard on a phone', async ({ page }) => {
  const label = uniqueLabel('E2E loyer');

  await page.goto('/budget/transactions');
  await settled(page);
  let editor = await openCreation(page);
  await selectAccount(editor.getByLabel('Compte', { exact: true }), 'Compte courant');
  await editor.getByLabel('Montant', { exact: true }).fill('85.40');
  await editor.getByLabel('Libellé', { exact: true }).fill(label);
  await editor.getByRole('combobox', { name: 'Catégorie' }).fill('Courses');
  await editor.getByRole('option', { name: 'Courses', exact: true }).click();
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(editor).toBeHidden();
  await settled(page);

  editor = await openCreation(page);
  const field = editor.getByRole('combobox', { name: 'Libellé', exact: true });
  const day = await editor.getByLabel('Date comptable').inputValue();
  await field.fill(label.slice(0, -1));
  const list = editor.getByRole('listbox', { name: 'Entrées précédentes' });
  const option = list.getByRole('option', { name: new RegExp(label) });
  await expect(option).toBeVisible();
  const box = (await list.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  const metrics = await option.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    overflow: element.scrollWidth - element.clientWidth,
  }));
  expect(metrics.height).toBeLessThanOrEqual(48);
  expect(metrics.overflow).toBe(0);
  // The category is a decorative icon before the label, named by its title, no longer on line 2.
  const mark = option.locator('strong').locator('xpath=preceding-sibling::*[1]');
  await expect(mark).toHaveAttribute('title', 'Courses');
  await expect(mark.locator('[data-icon]')).toHaveCount(1);
  await expect(option.locator('span[class*="meta"]')).not.toContainText('Courses');
  await auditAccessibility(page);

  await field.press('ArrowDown');
  await expect(field).toHaveAttribute('aria-activedescendant', (await option.getAttribute('id'))!);
  await field.press('Enter');

  await expect(list).toBeHidden();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(label);
  await expect(editor.getByLabel('Montant', { exact: true })).toHaveValue('85.40');
  await expect(editor.getByLabel('Date comptable')).toHaveValue(day);
  await expect(editor.getByText(/Repris de l’entrée du/)).toBeVisible();
  // Nothing is written by a suggestion: only the first entry exists.
  await editor.getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(movementRows(page, label)).toHaveCount(1);
});
