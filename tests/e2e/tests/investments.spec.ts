import { expect, test } from './support/test';
import { auditAccessibility } from './support/a11y';
import { auditLayout } from './support/audit';
import { settled } from './support/page';

for (const width of [1280, 360]) {
  test(`total-valued accounts are explained where the value chart is at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route('**/api/v1/holdings', async (route) => {
      const response = await route.fetch();
      const holdings = await response.json();
      await route.fulfill({
        json: {
          ...holdings,
          items: [],
          unsplitAccounts: [
            {
              accountId: '00000000-0000-7000-8000-000000000001',
              label: 'Compte global A',
              reason: 'TOTAL_VALUATION',
              securitiesValue: '800',
            },
            {
              accountId: '00000000-0000-7000-8000-000000000002',
              label: 'Compte global B',
              reason: 'TOTAL_VALUATION',
              securitiesValue: '200',
            },
          ],
        },
      });
    });
    await page.goto('/investments?view=asset');
    await settled(page);
    // Visible without opening anything, below the view switch, beside the value chart.
    const first = page.getByText(/Compte global A est valorisé en total/);
    await expect(first).toBeVisible();
    await expect(page.getByText(/Compte global B est valorisé en total/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Saisir une valorisation détaillée' })).toHaveCount(
      2,
    );
    const viewSwitch = await page
      .getByRole('group', { name: 'Affichage des positions' })
      .boundingBox();
    expect((await first.boundingBox())!.y).toBeGreaterThan(viewSwitch!.y + viewSwitch!.height);
    await expect(
      page.getByRole('heading', { name: 'Valeur de chaque actif dans le temps' }),
    ).toBeVisible();
    await expect(page.getByText('Aucune position détenue')).toHaveCount(0);
    expect(await auditLayout(page, false)).toEqual([]);
    await auditAccessibility(page);
  });
}

const ACCOUNT_A = '00000000-0000-7000-8000-0000000000a1';
const ACCOUNT_B = '00000000-0000-7000-8000-0000000000a2';

/** A deterministic history, so the chart specs do not depend on the dates of the demo valuations. */
async function mockHistory(page: import('@playwright/test').Page) {
  await page.route('**/api/v1/holdings/history?*', async (route) => {
    const by = new URL(route.request().url()).searchParams.get('by');
    await route.fulfill({
      json: {
        by,
        from: null,
        to: '2026-12-04',
        assetCode: 'EUR',
        reason: null,
        truncated: false,
        dates: ['2026-10-31', '2026-11-30'],
        series:
          by === 'ACCOUNT'
            ? [
                {
                  key: ACCOUNT_A,
                  kind: 'ACCOUNT',
                  label: 'Compte A',
                  accountId: ACCOUNT_A,
                  primaryGroupId: null,
                  values: ['1000.00', '1100.00'],
                },
                {
                  key: ACCOUNT_B,
                  kind: 'ACCOUNT',
                  label: 'Compte B',
                  accountId: ACCOUNT_B,
                  primaryGroupId: null,
                  values: ['500.00', null],
                },
              ]
            : [
                {
                  key: 'i1',
                  kind: 'INSTRUMENT',
                  label: 'ETF Un',
                  accountId: null,
                  primaryGroupId: null,
                  values: ['700.00', '800.00'],
                },
                {
                  key: 'UNSPLIT',
                  kind: 'UNSPLIT',
                  label: 'Comptes valorisés en total',
                  accountId: null,
                  primaryGroupId: null,
                  values: ['800.00', null],
                },
              ],
      },
    });
  });
}

for (const width of [1280, 360]) {
  for (const view of ['', '?view=asset']) {
    test(`charts the value of each ${view ? 'asset' : 'account'} with a legend and a table at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await mockHistory(page);
      await page.goto(`/investments${view}`);
      await settled(page);

      const chart = page.getByRole('img', {
        name: view
          ? 'Valeur de chaque actif dans le temps'
          : 'Valeur de chaque compte d’investissement dans le temps',
      });
      await expect(chart).toBeVisible();
      const legend = page.getByRole('list', { name: 'Légende des courbes' });
      const rows = legend.getByRole('button');
      await expect(rows).toHaveCount(2);

      // A press hides the line, a second one shows it again.
      const lines = chart.locator('[data-series]');
      await expect(lines).toHaveCount(2);
      // Straight or smoothed segments like the net worth curve, never stairs.
      for (const path of await lines.locator('path').all()) {
        await expect(path).toHaveAttribute('d', /^M[^HV]*$/);
      }
      // Lines take the accent of the interface (platinum by default), never a group or palette colour.
      await expect(lines.first().locator('path')).toHaveCSS('stroke', 'rgb(215, 219, 225)');
      await rows.first().click();
      await expect(rows.first()).toHaveAttribute('aria-pressed', 'false');
      await expect(lines).toHaveCount(1);
      await rows.first().click();
      await expect(lines).toHaveCount(2);

      // Hovering a month draws one dot on each visible line, and none on a hidden one.
      const dots = chart.locator('xpath=..').locator('[data-marker]');
      await expect(dots).toHaveCount(0);
      const box = (await chart.boundingBox())!;
      const left = { x: box.x + 2, y: box.y + box.height / 2 };
      const right = { x: box.x + box.width - 2, y: left.y };
      await page.mouse.move(left.x, left.y);
      await expect(dots).toHaveCount(2);
      // The second date has no value for one of the lines: no dot for it.
      await page.mouse.move(right.x, right.y);
      await expect(dots).toHaveCount(1);
      await page.mouse.move(left.x, left.y);
      await rows.first().click();
      await page.mouse.move(left.x + 1, left.y);
      await expect(dots).toHaveCount(1);
      await page.mouse.move(0, 0);
      await expect(dots).toHaveCount(0);
      await rows.first().click();
      await expect(lines).toHaveCount(2);

      // The table alternative stays in the page for screen readers, with no visible disclosure.
      await expect(page.getByText('Voir en tableau')).toHaveCount(0);
      const table = page.getByRole('table', { name: /Valeur dans le temps/ });
      await expect(table).toHaveCount(1);
      await expect(table.getByRole('columnheader')).toHaveCount(3);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      expect(await auditLayout(page, false)).toEqual([]);
      await auditAccessibility(page);
    });
  }
}
