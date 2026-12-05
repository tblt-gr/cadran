import type { Locator } from '@playwright/test';
import { expect, test } from './support/test';
import { settled } from './support/page';

/** A table never makes the page scroll sideways. */
async function expectNoOverflow(table: Locator) {
  await expect(table).toBeVisible();
  const overflow = await table.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const width of [360, 768, 1440]) {
  test.describe(`table surfaces at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 1024 });

    for (const route of [
      '/investments',
      '/investments?view=asset',
      '/investments/instruments',
      '/parameters/metric-policy',
    ]) {
      test(`keeps ${route} tables within the viewport`, async ({ page }) => {
        await page.goto(route);
        await settled(page);
        // The collapsed value table of the investments is checked by its own spec.
        const tables = page.getByRole('main').getByRole('table');
        await expectNoOverflow(
          route.startsWith('/investments?') || route === '/investments'
            ? page.getByRole('table', { name: 'Détail de la répartition' })
            : tables.last(),
        );
      });
    }

    test('keeps the monthly account recap within the viewport', async ({ page }) => {
      await page.goto('/budget');
      await settled(page);
      await expectNoOverflow(page.getByRole('table', { name: /Valeurs des comptes/ }));
    });

    // The one-line card rows only exist below 42rem.
    if (width <= 672) {
      test('stretches the cells of a monthly recap group row on mobile', async ({ page }) => {
        await page.goto('/budget');
        await settled(page);
        const table = page.getByRole('table', { name: /Valeurs des comptes/ });
        const groups = table.locator('tbody tr:has(> th[scope="rowgroup"])');
        await expect(groups.first()).toBeVisible();
        // Only an open group is measured.
        const folded = table.locator('tbody tr[data-expanded="false"] button');
        while ((await folded.count()) > 0) await folded.first().click();
        const rows = await groups.evaluateAll((trs) =>
          trs.map((tr) => ({
            height: Math.round(tr.getBoundingClientRect().height),
            cells: [...tr.children]
              .map((cell) => Math.round(cell.getBoundingClientRect().height))
              .filter((height) => height > 0),
          })),
        );
        expect(rows.length).toBeGreaterThan(0);
        for (const row of rows) {
          for (const height of row.cells) {
            expect(height, 'cells stretch to the row height').toBeGreaterThanOrEqual(
              row.height - 1,
            );
          }
        }
      });
    }

    test('keeps instrument links usable for short names and keyboard navigation', async ({
      page,
    }) => {
      await page.goto('/investments/instruments?q=Sanofi');
      await settled(page);
      const link = page.getByRole('link', { name: "Voir l'instrument Sanofi", exact: true });
      await expect(link).toBeVisible();
      const box = (await link.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await link.focus();
      await expect(link).toBeFocused();
      await page.keyboard.press('Enter');
      await settled(page);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sanofi');

      // A listed instrument need not be held. Use a position to check the account table.
      const held = (await (await page.request.get('/api/v1/holdings')).json()).items[0].instrument;
      await page.goto(`/investments/instruments/${held.id}`);
      await settled(page);
      await expectNoOverflow(page.getByRole('table', { name: 'Par compte', exact: true }));
    });

    test('keeps the instrument table skeleton within the viewport', async ({ page }) => {
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route('**/api/v1/instruments?*', async (route) => {
        await pending;
        await route.continue();
      });
      try {
        await page.goto('/investments/instruments');
        const skeleton = page.getByTestId('instruments-skeleton');
        await expect(skeleton).toBeVisible();
        await expect(skeleton.getByRole('status')).toHaveCount(1);
        // Hidden headings leave the tree on phones, so the cells are counted, not the roles.
        await expect(skeleton.locator('thead th')).toHaveCount(5);
        await expectNoOverflow(skeleton.getByRole('table'));
        release();
        await settled(page);
        await expect(skeleton).toHaveCount(0);
        await expectNoOverflow(page.getByRole('table', { name: 'Instruments', exact: true }));
      } finally {
        release();
        await page.unrouteAll({ behavior: 'wait' });
      }
    });

    test('opens the dated catalogue rules from the product details', async ({ page }) => {
      await page.goto('/parameters/catalog');
      await settled(page);
      await expect(
        page.getByRole('table', { name: 'Produits du catalogue système' }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: /^Détails de / })
        .first()
        .click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('table', { name: /^Règles datées de / })).toBeVisible();
    });
  });
}
