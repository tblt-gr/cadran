import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { CLOSURE_BLOCKER_LABEL, ensureClosureBlocker } from './support/closure-blocker';
import { parisMonthsAgo } from './support/dates';
import { navigateTo, selectAccount, settled } from './support/page';

/**
 * Closing a past month must make an ordinary write against it refused in the
 * UI, and reopening must bring it back to normal: the guarded-write
 * invariant (CLS-001 / AssertPeriodOpen) as a user actually experiences it,
 * not just as an HTTP contract test.
 *
 * Runs signed in as the e2e owner provisioned by `make e2e-provision`.
 */
test.describe('period closure', () => {
  test('closing a past month refuses a write dated in it, and reopening restores it', async ({
    page,
  }) => {
    await page.goto('/');
    await settled(page);

    // A month far enough in the past to be over, but distinct run to run: a
    // month closed by an earlier run of this same spec is reopened first,
    // below, so the close/reopen cycle stays repeatable.
    const target = parisMonthsAgo(2);
    const targetLabel = frenchMonthYear(target);

    // Only one modal is ever open at a time in this flow, so an unnamed
    // `dialog` role locator stays valid across its title change (the panel
    // relabels itself "Clôturer <mois>" / "Rouvrir <mois>" once a sub-form
    // opens); a name filter here would go stale the moment that happens.
    const closurePanel = page.getByRole('dialog');

    await test.step('open the period closure panel and select the target month', async () => {
      await openClosurePanel(page);
      await expect(closurePanel).toBeVisible();
      await closurePanel.locator('input[type="month"]').fill(target);
    });

    await test.step('reopen the month first if an earlier run left it closed', async () => {
      const reopenAction = closurePanel.getByRole('button', { name: 'Rouvrir le mois' });
      // The panel loads the month's state first: wait for either action before choosing.
      await expect(
        closurePanel.getByRole('button', { name: /^(Clôturer|Rouvrir) le mois$/ }),
      ).toBeVisible();
      if (await reopenAction.isVisible()) {
        await reopenAction.click();
        await closurePanel.getByLabel('Motif de la réouverture').fill('e2e: reset before re-run');
        await closurePanel.getByRole('button', { name: 'Confirmer la réouverture' }).click();
        await expect(closurePanel.getByText('Mois ouvert')).toBeVisible();
      }
    });

    await test.step('close the month, confirming every blocking condition it reports', async () => {
      await closurePanel.getByRole('button', { name: 'Clôturer le mois' }).click();
      await expect(
        closurePanel.getByRole('heading', { name: `Clôturer ${targetLabel}` }),
      ).toBeVisible();

      // Zero to three named conditions (unreconciled account, unexplained
      // discrepancy, pending transactions) can block: each needs its own
      // checkbox and reason, never a single "force" switch (CLS-001).
      const blockers = closurePanel.locator('fieldset');
      const blockerCount = await blockers.count();
      for (let index = 0; index < blockerCount; index += 1) {
        const blocker = blockers.nth(index);
        await blocker.getByRole('checkbox').check();
        await blocker.getByRole('textbox').fill(`e2e: confirmed for the ${targetLabel} closure`);
      }

      await closurePanel.getByRole('button', { name: 'Confirmer la clôture' }).click();
      await expect(closurePanel.getByText('Mois clôturé')).toBeVisible();
    });

    await closurePanel.getByRole('button', { name: 'Fermer' }).click();
    await expect(closurePanel).toBeHidden();

    await test.step('a transaction dated in the closed month is refused with the shared reason', async () => {
      await page.goto('/budget/transactions');
      await settled(page);
      await page.getByRole('button', { name: 'Nouvelle transaction' }).click();
      const editor = page.getByRole('dialog');
      await selectAccount(editor.getByLabel('Compte', { exact: true }), 'Compte courant');
      await editor.getByLabel('Date comptable').fill(`${target}-10`);
      await editor.getByLabel('Montant').fill('-12.34');
      await editor.getByLabel('Libellé').fill('e2e: write against a closed month');
      await editor.getByRole('button', { name: 'Enregistrer' }).click();

      await expect(editor.getByRole('alert')).toContainText(
        'Cette opération touche une période clôturée. Rouvrez la période avant de modifier ses mouvements.',
      );
      await editor.getByRole('button', { name: 'Fermer' }).click();
    });

    await test.step('reopening with a reason makes the month writable again', async () => {
      await openClosurePanel(page);
      await closurePanel.locator('input[type="month"]').fill(target);
      await closurePanel.getByRole('button', { name: 'Rouvrir le mois' }).click();
      await closurePanel
        .getByLabel('Motif de la réouverture')
        .fill('e2e: end of period-closure spec');
      await closurePanel.getByRole('button', { name: 'Confirmer la réouverture' }).click();

      await expect(closurePanel.getByText('Mois ouvert')).toBeVisible();
      await closurePanel.getByRole('button', { name: 'Fermer' }).click();
    });
  });
});

test.describe('period closure blockers', () => {
  test('a blocking account is listed with a fix that opens its modal and is not reopened by Back', async ({
    page,
  }) => {
    const month = parisMonthsAgo(1);
    const restore = await ensureClosureBlocker(page.request, month);
    try {
      await page.goto('/');
      await settled(page);
      const closurePanel = page.getByRole('dialog');
      await openClosurePanel(page);
      await closurePanel.locator('input[type="month"]').fill(month);
      await expect(
        closurePanel.getByRole('button', { name: /^(Clôturer|Rouvrir) le mois$/ }),
      ).toBeVisible();

      const row = closurePanel
        .getByRole('listitem')
        .filter({ has: page.getByRole('link', { name: CLOSURE_BLOCKER_LABEL, exact: true }) })
        .last();
      const fix = row.getByRole('link', { name: 'Saisir le solde', exact: true });
      // A long list of blocking accounts starts folded.
      const folded = closurePanel.locator('details:not([open]) > summary');
      await expect(fix.or(folded.first()).first()).toBeVisible();
      while ((await folded.count()) > 0) await folded.first().click();

      await fix.click();
      await expect(closurePanel).toBeHidden();
      await expect(page).toHaveURL(/\/accounts\/[^/?]+\?tab=balance$/);
      await expect(page.getByRole('dialog')).toBeVisible();

      await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
      await page.goBack();
      await page.goForward();
      await expect(page.getByRole('dialog')).toBeHidden();
    } finally {
      await restore();
    }
  });
});

/** The closure panel opens from the monthly Budget page's header icon button. */
async function openClosurePanel(page: Page): Promise<void> {
  await navigateTo(page, 'Budget');
  await page.getByRole('button', { name: 'Clôturer ce mois' }).click();
}

/** The French "month année" label the closure panel titles itself with. */
function frenchMonthYear(period: string): string {
  return new Intl.DateTimeFormat('fr', { month: 'long', timeZone: 'UTC', year: 'numeric' }).format(
    new Date(`${period}-01T12:00:00Z`),
  );
}
