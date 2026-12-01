import { expect, test } from '@playwright/test';
import { auditAccessibility } from './support/a11y';
import { loseNextResponse } from './support/lost-response';
import { openMovementEditModal } from './support/edit-movement';
import {
  clickPageAction,
  movementRows,
  settled,
  uniqueLabel,
  selectAccount,
  accountOptionText,
} from './support/page';

test.describe('internal transfer', () => {
  test('records both legs of a transfer between two accounts', async ({ page }) => {
    const label = uniqueLabel('E2E virement');

    await page.goto('/budget/transactions');
    await settled(page);

    await clickPageAction(page, 'Nouveau virement');
    const editor = page.getByRole('dialog', { name: 'Nouveau virement' });
    await selectAccount(editor.getByLabel('Compte source'), 'Compte courant');
    await selectAccount(editor.getByLabel('Compte de destination'), 'Livret A');
    await editor.getByLabel('Montant (EUR)').fill('25.00');
    await editor.getByLabel('Libellé').fill(label);
    await editor.getByRole('button', { name: 'Créer le virement' }).click();
    await expect(editor).toBeHidden();

    // A transfer is atomic: the same label carries an outflow and an inflow, and neither is a
    // spending or an income.
    const legs = movementRows(page, label);
    await expect(legs).toHaveCount(2);
    await expect(legs.getByRole('img', { name: 'Sortie de 25,00 €' })).toBeVisible();
    await expect(legs.getByRole('img', { name: 'Entrée de 25,00 €' })).toBeVisible();
  });

  test('records one transfer when the first response is lost and the save is retried', async ({
    page,
  }) => {
    const label = uniqueLabel('E2E virement perdu');
    await page.goto('/budget/transactions');
    await settled(page);
    await loseNextResponse(page, '**/api/v1/transfers');

    await clickPageAction(page, 'Nouveau virement');
    const editor = page.getByRole('dialog', { name: 'Nouveau virement' });
    await selectAccount(editor.getByLabel('Compte source'), 'Compte courant');
    await selectAccount(editor.getByLabel('Compte de destination'), 'Livret A');
    await editor.getByLabel('Montant (EUR)').fill('7.00');
    await editor.getByLabel('Libellé').fill(label);
    await editor.getByRole('button', { name: 'Créer le virement' }).click();
    await expect(editor.getByRole('alert')).toBeVisible();

    await editor.getByRole('button', { name: 'Créer le virement' }).click();
    await expect(editor).toBeHidden();
    await expect(movementRows(page, label)).toHaveCount(2);
  });

  test('refuses a transfer between an account and itself', async ({ page }) => {
    await page.goto('/budget/transactions');
    await settled(page);

    await clickPageAction(page, 'Nouveau virement');
    const editor = page.getByRole('dialog', { name: 'Nouveau virement' });
    await selectAccount(editor.getByLabel('Compte source'), 'Compte courant');
    await selectAccount(editor.getByLabel('Compte de destination'), 'Compte courant');
    await editor.getByLabel('Montant (EUR)').fill('5.00');
    await editor.getByRole('button', { name: 'Créer le virement' }).click();

    await expect(editor).toBeVisible();
    await expect(editor.getByLabel('Compte de destination')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});

test.describe('transfer fee edit', () => {
  test('keeps the fee positive in the field and refuses an invalid one by keyboard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const edit = await openMovementEditModal(page, 'transfer');
    await edit.getByText('Champs avancés').click();
    const fee = edit.getByLabel(/^Montant des frais/);
    await expect(fee).toHaveValue('');
    await fee.fill('-1.50');
    await page.keyboard.press('Enter');
    await expect(fee).toBeFocused();
    await expect(fee).toHaveAttribute('aria-invalid', 'true');
    await expect(edit).toBeVisible();
    await fee.fill('1.50');
    await edit.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(edit).toBeHidden();
  });
});

test('a transfer from an account locks its source and focuses the destination', async ({
  page,
}) => {
  const label = uniqueLabel('E2E compte virement');
  await page.goto('/accounts');
  await settled(page);
  const href = await page
    .getByRole('link', { name: /Livret A/ })
    .first()
    .getAttribute('href');
  expect(href).toBeTruthy();
  await page.goto(href!);
  await settled(page);
  const trigger = page.getByRole('button', { name: 'Nouveau virement', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const editor = page.getByRole('dialog', { name: 'Nouveau virement' });
  const source = editor.getByLabel('Compte source');
  const destination = editor.getByLabel('Compte de destination');
  await expect(source).toBeDisabled();
  await expect(source.locator('option:checked')).toHaveText(accountOptionText('Livret A'));
  await expect(destination).toBeEnabled();
  await expect(destination).toBeFocused();
  // Seeded accounts have no primary; wait for the loaded choices before checking the default.
  await expect(
    destination.getByRole('option', { name: accountOptionText('Compte courant') }),
  ).toHaveCount(1);
  await expect(destination).toHaveValue('');
  await expect(destination.getByRole('option', { name: 'Livret A', exact: true })).toHaveCount(0);
  await auditAccessibility(page);
  await destination.selectOption('');
  await editor.getByRole('button', { name: 'Créer le virement' }).click();
  await expect(destination).toHaveAttribute('aria-invalid', 'true');
  await selectAccount(destination, 'Compte courant');
  await editor.getByLabel('Montant (EUR)').fill('5.00');
  await editor.getByLabel('Libellé').fill(label);
  await editor.getByRole('button', { name: 'Créer le virement' }).click();
  await expect(editor).toBeHidden();
  await page
    .getByRole('navigation', { name: 'Sections du compte' })
    .getByRole('link', { name: 'Opérations' })
    .click();
  await settled(page);
  await expect(
    movementRows(page, label).getByRole('img', { name: 'Sortie de 5,00 €' }),
  ).toBeVisible();
});
