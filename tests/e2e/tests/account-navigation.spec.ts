import { expect, test } from './support/test';
import { resolveFixtures } from './support/fixtures';
import { settled } from './support/page';

for (const width of [1440, 360]) {
  test(`unified account navigation and saved performance columns at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const fixtures = await resolveFixtures(page);
    await page.goto(fixtures.account);
    await settled(page);
    // On a phone the detail page's back arrow starts the line; the title follows it.
    const lineStart =
      width < 768
        ? page.getByRole('link', { name: /^Retour/ })
        : page.getByRole('heading', { level: 1 });
    const titleLeft = await lineStart.evaluate((element) => element.getBoundingClientRect().left);
    const contentLeft = await page
      .getByRole('main')
      .evaluate((element) => element.getBoundingClientRect().left);
    expect(titleLeft).toBeCloseTo(contentLeft, 1);
    const cursor = page.getByRole('slider', { name: 'Historique du solde' });
    await expect(cursor).toBeVisible();
    await cursor.focus();
    await cursor.press('End');
    const latestDate = await cursor.getAttribute('aria-valuetext');
    await cursor.press('Home');
    await expect(cursor).not.toHaveAttribute('aria-valuetext', latestDate!);
    await expect(page.getByText('Identité', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Actions du compte/ })).toHaveText('');
    await page.screenshot({
      path: `${process.env.E2E_OUTPUT_DIR ?? 'test-results'}/current-account-${width}.png`,
      fullPage: true,
    });
    // Keyboard only: the Compte tab records a balance from its account menu.
    const accountMenu = page.getByRole('button', { name: /^Actions du compte/ });
    await accountMenu.focus();
    await accountMenu.press('Enter');
    const record = page.getByRole('menuitem', { name: 'Enregistrer un solde' });
    await record.focus();
    await record.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(accountMenu).toBeFocused();
    const accountNav = page.getByRole('navigation', { name: 'Sections du compte' });
    await expect(accountNav.getByRole('link').first()).toHaveText('Compte');
    await expect(accountNav.getByRole('link').nth(1)).toHaveText('Opérations');
    await expect(accountNav.getByRole('link').nth(2)).toHaveText('Solde');
    await expect(page.getByRole('heading', { name: 'Mouvements', exact: true })).toHaveCount(0);
    const facetRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/v1/transactions/facets') {
        facetRequests.push(request.url());
      }
    });
    await accountNav.getByRole('link', { name: 'Opérations' }).click();
    await settled(page);
    await expect(page.getByRole('heading', { name: 'Mouvements', exact: true })).toHaveClass(
      'sr-only',
    );
    await expect(page.getByRole('searchbox')).toHaveCount(1);
    await expect(page.getByLabel('Instrument', { exact: true })).toHaveCount(0);
    // The operations share the transaction filters: a column on wide screens, a sheet on narrow.
    const filtersToggle = page.getByRole('button', { name: /^Filtres/ });
    const sheet = (await filtersToggle.getAttribute('aria-haspopup')) === 'dialog';
    if (sheet) await filtersToggle.click();
    const filters = sheet
      ? page.getByRole('dialog', { name: 'Filtres' })
      : page.getByRole('complementary', { name: 'Filtres' });
    await expect(filters.locator('summary', { hasText: 'Comptes' })).toHaveCount(0);
    await filters.locator('summary', { hasText: 'Nature' }).click();
    const expense = filters.getByRole('checkbox', { name: 'Dépense', exact: true });
    await expect(filters.getByRole('checkbox', { name: /, \d+ transactions?$/ })).toHaveCount(0);
    await expense.check();
    await expect(expense).toBeChecked();
    await expense.uncheck();
    if (sheet) await page.keyboard.press('Escape');
    await settled(page);
    expect(facetRequests, 'account operations never request global filter counts').toEqual([]);
    await page.screenshot({
      path: `${process.env.E2E_OUTPUT_DIR ?? 'test-results'}/operations-${width}.png`,
      fullPage: true,
    });

    await page.goto(fixtures.portfolio);
    await settled(page);
    const nav = page.getByRole('navigation', { name: 'Sections du portefeuille' });
    await expect(nav.getByRole('link').first()).toHaveText('Compte');
    await expect(nav.getByRole('link').nth(1)).toHaveText('Opérations');
    await expect(nav.getByRole('link', { name: 'Espèces', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Évolution de la valeur' })).toBeVisible();
    await expect(page.getByLabel('Situation au', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Aujourd/ })).toHaveCount(0);
    await page.screenshot({
      path: `${process.env.E2E_OUTPUT_DIR ?? 'test-results'}/account-${width}.png`,
      fullPage: true,
    });
    await nav.getByRole('link', { name: 'Opérations' }).click();
    await settled(page);
    await expect(page.getByLabel('Situation au', { exact: true })).toHaveCount(0);
    // Up to 767 px the inputs wait behind the Filtrer button, in a sheet.
    if (width < 768) {
      await expect(page.getByLabel('Du', { exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: /^Filtrer/ }).click();
    }
    await expect(page.getByLabel('Du', { exact: true })).toHaveCount(1);
    await expect(page.getByLabel('Au', { exact: true })).toHaveCount(1);
    await expect(page.getByLabel('Instrument', { exact: true })).toHaveCount(1);
    // Keyboard only: the disclosure, Tab to a checkbox, Space, then Escape.
    const types = page.getByRole('button', { name: /^Types d’opération/ });
    await types.focus();
    await types.press('Enter');
    const group = page.getByRole('group', { name: 'Types d’opération' });
    await page.keyboard.press('Tab');
    const purchase = group.getByRole('checkbox', { name: 'Achat', exact: true });
    await expect(purchase).toBeFocused();
    await page.keyboard.press('Space');
    await expect(purchase).toBeChecked();
    // A pointer press on the label toggles it without closing the group.
    await group.getByText('Achat', { exact: true }).click();
    await expect(purchase).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(group).toHaveCount(0);
    await expect(types).toBeFocused();
    // The first Escape closed the group only, not the sheet around it.
    if (width < 768) {
      await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Filtres' })).toHaveCount(0);
    }
    await settled(page);
    await page.screenshot({
      path: `${process.env.E2E_OUTPUT_DIR ?? 'test-results'}/investment-operations-${width}.png`,
      fullPage: true,
    });
    await nav.getByRole('link', { name: 'Performance' }).click();
    await settled(page);
    await expect(page.getByRole('heading', { name: 'Évolution de la valeur' })).toHaveCount(0);
    const taxes = page.getByRole('checkbox', { name: 'Taxes', exact: true });
    const saved = () =>
      page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/v1/interface-preferences') &&
          response.request().method() === 'PUT' &&
          response.ok(),
      );
    await page.getByRole('button', { name: 'Colonnes affichées' }).click();
    await Promise.all([saved(), taxes.click()]);
    try {
      await page.reload();
      await settled(page);
      await page.getByRole('button', { name: 'Colonnes affichées' }).click();
      await expect(taxes).not.toBeChecked();
      await page.screenshot({
        path: `${process.env.E2E_OUTPUT_DIR ?? 'test-results'}/performance-${width}.png`,
        fullPage: true,
      });
    } finally {
      // The choice is stored with the workspace: the next test starts from every column.
      await page.reload();
      await settled(page);
      await page.getByRole('button', { name: 'Colonnes affichées' }).click();
      if (!(await taxes.isChecked())) await Promise.all([saved(), taxes.click()]);
    }
  });
}

test('passbook account does not present a balance-based estimate as earned interest', async ({
  page,
}) => {
  await page.goto('/accounts');
  await settled(page);
  const href = await page
    .getByRole('link', { name: /Livret/ })
    .first()
    .getAttribute('href');
  expect(href).toBeTruthy();
  await page.goto(href!);
  await settled(page);
  await expect(page.getByRole('heading', { name: 'Historique du solde' })).toBeVisible();
  await expect(page.getByText('Taux dû au titulaire', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Sur le solde observé/)).toHaveCount(0);
  await expect(page.getByText(/intérêt calculé/)).toHaveCount(0);
});
