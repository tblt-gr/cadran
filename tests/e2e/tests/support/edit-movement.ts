import { expect, type Locator, type Page } from '@playwright/test';
import { clickPageAction, movementRows, settled, uniqueLabel, selectAccount } from './page';

/** Own fixtures keep editing audits independent of the shared ledger's current row order. */
export async function openMovementEditModal(
  page: Page,
  kind: 'transaction' | 'transfer' | 'refund',
) {
  await page.goto('/budget/transactions');
  await settled(page);
  let label = uniqueLabel(`Audit ${kind} modifiable`);
  const isTransfer = kind === 'transfer';
  await clickPageAction(page, isTransfer ? 'Nouveau virement' : 'Nouvelle transaction');
  await settled(page);
  const creation = page.getByRole('dialog');
  if (isTransfer) {
    await selectAccount(creation.getByLabel('Compte source'), 'Compte courant');
    await selectAccount(creation.getByLabel('Compte de destination'), 'Livret A');
    await creation.getByLabel('Montant (EUR)').fill('1.00');
  } else {
    await selectAccount(creation.getByLabel('Compte', { exact: true }), 'Compte courant');
    await creation.getByLabel('Montant', { exact: true }).fill('-1.00');
  }
  await creation.getByLabel('Libellé', { exact: true }).fill(label);
  await creation
    .getByRole('button', { name: isTransfer ? 'Créer le virement' : 'Enregistrer', exact: true })
    .click();
  await expect(creation).toBeHidden();
  await settled(page);
  const rows = movementRows(page, label);
  await expect(rows).toHaveCount(isTransfer ? 2 : 1);
  await openActions(rows.first());
  if (kind === 'refund') {
    await page
      .getByRole('menuitem', { name: /^Créer un remboursement/ })
      .or(page.getByRole('button', { name: /^Créer un remboursement/ }))
      .click();
    await settled(page);
    const refund = page.getByRole('dialog');
    await selectAccount(
      refund.getByRole('combobox', { name: 'Compte', exact: true }),
      'Compte courant',
    );
    // The ledger runs on Paris time: a UTC date is the day before between 00:00 and 02:00 there.
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
    await refund.getByLabel('Date comptable').fill(day);
    label = uniqueLabel('Audit refund correction');
    await refund.getByLabel('Libellé', { exact: true }).fill(label);
    const refundAmount = refund.getByLabel('Montant', { exact: true });
    await refundAmount.fill('0.');
    await expect(refundAmount).toHaveValue('0.');
    await expect(
      refund.getByRole('button', { name: 'Créer le remboursement', exact: true }),
    ).toBeDisabled();
    await refundAmount.fill('0,6');
    await expect(refundAmount).toHaveValue('0,6');
    await expect(
      refund.getByRole('button', { name: 'Créer le remboursement', exact: true }),
    ).toBeEnabled();
    await refund.getByRole('button', { name: 'Créer le remboursement', exact: true }).click();
    await expect(refund).toBeHidden();
    await settled(page);
    await openActions(movementRows(page, label));
  }
  // A row menu holds menu items; a phone detail dialog holds buttons.
  await page
    .getByRole('menuitem', { name: /^Modifier/ })
    .or(page.getByRole('button', { name: /^Modifier/ }))
    .click();
  await settled(page);
  return page.getByRole('dialog', {
    name: isTransfer ? 'Modifier le virement' : 'Modifier la transaction',
  });
}

/** A phone row carries no action menu: its detail dialog holds the same actions as buttons. */
export async function openActions(row: Locator) {
  const menu = row.getByRole('button', { name: /^Actions de la transaction/ });
  if (await menu.isVisible()) {
    await menu.click();
    return;
  }
  await row.getByRole('button', { name: /^Consulter la transaction/ }).click();
}
