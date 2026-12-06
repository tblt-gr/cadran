import type { Page } from '@playwright/test';
import { withViewport } from './support/context';
import { parisMonthsAgo, parisToday } from './support/dates';
import { settled } from './support/page';
import { expect, test } from './support/test';

const year = () => parisToday().slice(0, 4);
const cards = [
  ['monthly', () => `/budget/${parisMonthsAgo(1).replace('-', '/')}`, 'Flux du mois'],
  ['annual', () => `/budget/${year()}`, 'Flux de l’année'],
  ['multi-year', () => `/budget/${year()}?view=multi`, 'Flux de la période'],
] as const;

/** What a hover effect could change: the opacity of the bands and the stroke of the nodes. */
const look = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('svg path, svg rect, svg text')].map((element) => {
      const style = getComputedStyle(element);

      return `${style.strokeOpacity}|${style.stroke}|${style.fillOpacity}|${style.textDecorationLine}`;
    }),
  );

/** The diagram draws its links a moment after the data arrives: read it once it holds still. */
async function stableLook(page: Page): Promise<string[]> {
  let previous = await look(page);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.waitForTimeout(250);
    const current = await look(page);
    if (JSON.stringify(current) === JSON.stringify(previous)) return current;
    previous = current;
  }

  return previous;
}

for (const [name, route, title] of cards) {
  test(`the ${name} money flow does nothing under the pointer`, async ({ page }) => {
    await page.goto(route());
    await settled(page);
    const card = page.getByRole('region', { name: title, exact: true });
    await card.scrollIntoViewIfNeeded();
    const link = card.locator('svg g[role="img"] path').first();
    const node = card.locator('[data-flow-node]').first();
    const label = card.locator('svg a').first();
    const before = await stableLook(page);

    await expect(link).toBeVisible();
    for (const target of [link, node, label]) {
      if ((await target.count()) === 0) continue;
      await target.hover({ force: true });
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      expect(await look(page)).toEqual(before);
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
