import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { settled } from './support/page';

// A service worker would answer the report requests before the route could hold them.
test.use({ serviceWorkers: 'block' });

const annualRequest = /\/api\/v1\/reports\/annual\/\d{4}(\?|$)/;
const multiYearRequest = /\/api\/v1\/reports\/multi-year(\?|$)/;

/** Holds every request matching `url` until the returned function is called. */
async function hold(page: Page, url: RegExp): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

async function firstColumnWidth(table: Locator): Promise<number> {
  const header = table.locator('thead th').first();
  await expect(header).toBeVisible();
  await header.page().evaluate(() => document.fonts.ready);
  return (await header.boundingBox())!.width;
}

for (const width of [768, 1280]) {
  test.describe(`report first column at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('keeps its width when the annual report arrives', async ({ page }) => {
      const release = await hold(page, annualRequest);
      await page.goto('/budget/2026');
      const pending = await firstColumnWidth(
        page.getByTestId('annual-report-skeleton').locator('table'),
      );
      release();
      await settled(page);
      const loaded = await firstColumnWidth(
        page.getByRole('table', { name: 'Rapport 2026', exact: true }),
      );

      expect(Math.abs(loaded - pending)).toBeLessThanOrEqual(1);
    });

    test('keeps its width while the multi-year report arrives', async ({ page }) => {
      const releaseRange = await hold(page, multiYearRequest);
      const releaseYears = await hold(page, annualRequest);
      await page.goto('/budget/2026?view=multi');
      const unknownRange = await firstColumnWidth(
        page.getByTestId('multi-year-report-skeleton').locator('table').first(),
      );
      releaseRange();
      const knownYears = await firstColumnWidth(
        page.getByTestId('detailed-reports-skeleton').locator('table'),
      );
      releaseYears();
      await settled(page);
      const loaded = await firstColumnWidth(page.getByRole('table', { name: /^Rapport détaillé/ }));

      expect(Math.abs(loaded - unknownRange)).toBeLessThanOrEqual(1);
      expect(Math.abs(loaded - knownYears)).toBeLessThanOrEqual(1);
    });
  });
}
