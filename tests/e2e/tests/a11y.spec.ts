import { auditAccessibility } from './support/a11y';
import { auditedModals, auditedRoutes, catalog, openCatalogModal } from './support/catalog';
import { withContext } from './support/context';
import { resolveFixtures, type Fixtures } from './support/fixtures';
import { settled } from './support/page';
import { keyboardJourneys } from './support/a11y-keyboard';
import { expect, test } from './support/test';

let fixtures: Fixtures;
test.beforeAll(async ({ browser }, testInfo) => {
  const { viewport, hasTouch, isMobile } = testInfo.project.use;
  fixtures = await withContext(browser, { viewport, hasTouch, isMobile }, resolveFixtures);
});

const entry = (id: string) => catalog.find((candidate) => candidate.id === id)!;

for (const { id, route } of auditedRoutes('a11y')) {
  test(`WCAG AA ${id}`, async ({ page }) => {
    await page.goto(route(fixtures));
    await settled(page);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await auditAccessibility(page);
  });

  test(`320 px reflow ${id}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(route(fixtures));
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

for (const { id } of auditedModals('a11y')) {
  test(`WCAG AA modal ${id}`, async ({ page }) => {
    await openCatalogModal(page, id, fixtures);
    await expect(page.getByRole('dialog').last()).toBeVisible();
    await auditAccessibility(page);
  });
}

test('account actions remain reachable when the viewport shrinks', async ({ page }) => {
  await page.goto('/accounts');
  await settled(page);
  const trigger = page.getByRole('button', { name: /^Actions du compte/ }).first();
  // The groups load one after the other and may change which account comes first.
  await expect(trigger).toBeVisible();
  await settled(page);
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const menu = page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);
  await expect(menu).toBeInViewport({ ratio: 1 });
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: viewport.width, height: 400 });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.getByRole('menuitem', { name: /^Modifier/ }).click();
  await settled(page);
  await expect(page.getByRole('dialog')).toBeVisible();
});

keyboardJourneys();

test('invalid transaction and transfer errors describe their controls', async ({ page }) => {
  for (const modal of ['transaction error', 'transfer error'] as const) {
    await openCatalogModal(page, modal, fixtures);
    const invalid = page.getByRole('dialog').locator('[aria-invalid="true"]');
    expect(await invalid.count()).toBeGreaterThan(0);
    for (const field of await invalid.all()) {
      await expect(field).toHaveAccessibleDescription(/.+/);
    }
  }
});

test('dashboard and report charts retain readable data equivalents', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  const wealth = page.locator('figure').filter({ has: page.locator('#wealth-chart-title') });
  await expect(wealth.getByRole('table')).toBeAttached();
  await expect(wealth.getByRole('table')).toHaveAccessibleName('Évolution du patrimoine');
  expect(await wealth.getByRole('table').getByRole('row').count()).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Camembert', exact: true }).click();
  const allocation = page.getByRole('region', { name: 'Allocation', exact: true });
  await expect(allocation.getByRole('list')).toBeVisible();
  expect(await allocation.getByRole('listitem').count()).toBeGreaterThan(0);
  for (const id of ['/budget/:year', '/budget/:year?view=multi']) {
    await page.goto(entry(id).route(fixtures));
    await settled(page);
    const disclosures = page
      .locator('details')
      .filter({ has: page.getByText('Voir les données', { exact: true }) });
    // The report may still be mounting when no skeleton is drawn yet.
    await expect(disclosures.nth(1)).toBeVisible();
    await settled(page);
    expect(await disclosures.count()).toBeGreaterThanOrEqual(2);
    for (const disclosure of await disclosures.all()) {
      await disclosure.locator('summary').click();
      await expect(disclosure.getByRole('table')).toBeVisible();
      expect(await disclosure.getByRole('row').count()).toBeGreaterThan(1);
    }
    await auditAccessibility(page);
  }
});

for (const kind of ['portfolio', 'insurance'] as const) {
  test(`${kind} charts retain monthly text and complete allocation tables`, async ({
    page,
  }, testInfo) => {
    await page.goto(`${fixtures[kind]}?tab=performance`);
    await settled(page);
    if (testInfo.project.name === 'Mobile 360') {
      await expect(page.getByRole('article', { name: 'janvier', exact: true })).toBeVisible();
      await expect(page.getByRole('article', { name: 'décembre', exact: true })).toBeVisible();
    } else {
      const table = page.getByRole('table', { name: 'Performance par mois', exact: true });
      await expect(table).toBeVisible();
      expect(await table.getByRole('row').count()).toBeGreaterThanOrEqual(13);
    }
    await page.goto(`${fixtures[kind]}?tab=positions`);
    await settled(page);
    // A contract splits its supports in its own table, beside the supports list.
    const table = page.getByRole('table', {
      name: kind === 'insurance' ? 'Répartition du contrat' : 'Détail de la répartition',
    });
    await expect(table).toBeVisible();
    expect(await table.getByRole('row').count()).toBeGreaterThan(1);
  });
}
