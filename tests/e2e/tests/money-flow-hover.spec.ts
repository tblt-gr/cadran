import type { Locator } from '@playwright/test';
import { withViewport } from './support/context';
import { parisMonthsAgo, parisToday } from './support/dates';
import { settled } from './support/page';
import { expect, test } from './support/test';

const year = () => parisToday().slice(0, 4);
const cards = [
  ['monthly', () => `/budget/${parisMonthsAgo(1).replace('-', '/')}`, 'Flux du mois'],
  // A full month of demo movements gives the annual flow non-degenerate bands even in January.
  ['annual', () => `/budget/${parisMonthsAgo(1).slice(0, 4)}`, 'Flux de l’année'],
  ['multi-year', () => `/budget/${year()}?view=multi`, 'Flux de la période'],
] as const;

const tooltip = (card: Locator) => card.locator('[role="tooltip"]');

/** The diagram draws its links a moment after the data arrives: wait until the bands hold still. */
async function stableBands(card: Locator): Promise<number> {
  let previous = -1;
  let still = 0;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await card.page().waitForTimeout(250);
    const current = await card.locator('svg g[role="img"] path[class*="band"]').count();
    still = current === previous ? still + 1 : 0;
    if (still >= 3) return current;
    previous = current;
  }

  return previous;
}

for (const [name, route, title] of cards) {
  test(`the ${name} money flow names the figure of a node or link under the pointer`, async ({
    page,
  }) => {
    await page.goto(route());
    await settled(page);
    const card = page.getByRole('region', { name: title, exact: true });
    await card.scrollIntoViewIfNeeded();
    const link = card.locator('svg g[role="img"] path[class*="band"]').first();
    const node = card.locator('[data-flow-node]').first();
    const label = card.locator('svg a').first();
    await expect(link).toBeVisible();
    await expect(node.or(label).first()).toBeVisible();
    expect(await stableBands(card)).toBeGreaterThan(0);
    await expect(tooltip(card)).toHaveCount(0);

    for (const target of [link, node, label]) {
      if ((await target.count()) === 0) continue;
      await target.hover({ force: true });
      await expect(tooltip(card)).toHaveCount(1);
      await expect(tooltip(card)).toContainText(/\d/);
      await card.page().mouse.move(0, 0);
      await expect(tooltip(card)).toHaveCount(0);
    }
  });

  test(`the ${name} money flow draws no circle and no amount before a label`, async ({ page }) => {
    await page.goto(route());
    await settled(page);
    const card = page.getByRole('region', { name: title, exact: true });
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('svg a text').first()).toBeVisible();
    await expect(card.locator('svg circle')).toHaveCount(0);
    for (const text of await card.locator('svg a text').allTextContents()) {
      expect(text).not.toMatch(/\d+[,.]\d{2}\s?(€|%)/);
    }
  });
}

test('the money flow draws one unnamed junction bar at 360 px as a list', async ({ browser }) => {
  await withViewport(browser, { width: 360, height: 900, touch: true }, async (page) => {
    await page.goto(cards[1][1]());
    await settled(page);
    const card = page.getByRole('region', { name: cards[1][2], exact: true });
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('svg [aria-hidden="true"] > rect')).toHaveCount(0);
  });
});
