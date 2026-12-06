import type { Locator, Page } from '@playwright/test';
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
const black = 'rgb(0, 0, 0)';

/** What a keyboard focus draws on a label link: the paint of the link itself and of its label. */
const focusMark = (link: Locator) =>
  link.evaluate((element) => {
    const label = element.querySelector('text')!;
    const link = getComputedStyle(element);
    const text = getComputedStyle(label);

    return {
      linkDecoration: link.textDecorationLine,
      linkFill: link.fill,
      linkOutline: link.outlineColor,
      textDecoration: text.textDecorationLine,
      textFill: text.fill,
    };
  });

/** The theme is a stored preference: answer the read with the one under test. */
async function useTheme(page: Page, theme: string) {
  await page.route('**/api/v1/interface-preferences', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), theme } });
  });
}

for (const theme of ['dark', 'light']) {
  for (const [name, route, title] of cards) {
    test(`the ${name} money flow draws its focus and hover marks in the text colour in the ${theme} theme`, async ({
      page,
    }) => {
      await useTheme(page, theme);
      await page.goto(route());
      await settled(page);
      const card = page.getByRole('region', { name: title, exact: true });
      await card.scrollIntoViewIfNeeded();
      const link = card.locator('svg a').first();
      await expect(link).toBeVisible();
      await link.focus();
      await expect(link).toBeFocused();
      const text = await link.locator('text').evaluate((element) => getComputedStyle(element).fill);

      const mark = await focusMark(link);
      expect(mark.linkFill).not.toBe(black);
      expect(mark.linkFill).toBe(text);
      expect(mark.textFill).toBe(text);
      expect(mark.linkOutline).not.toBe(black);

      await link.blur();
      await link.hover({ force: true });
      const hovered = await focusMark(link);
      expect(hovered.linkDecoration).toBe('none');
      expect(hovered.textDecoration).toBe('underline');
      expect(hovered.textFill).toBe(text);
    });
  }
}

test('the money flow list draws no mark under the pointer at 360 px', async ({ browser }) => {
  await withViewport(browser, { width: 360, height: 900, touch: true }, async (page) => {
    await useTheme(page, 'light');
    await page.goto(cards[0][1]());
    await settled(page);
    const card = page.getByRole('region', { name: cards[0][2], exact: true });
    await card.scrollIntoViewIfNeeded();
    const link = card.locator('ul a').first();
    await expect(link).toBeVisible();
    await link.hover({ force: true });
    expect(await link.evaluate((element) => getComputedStyle(element).textDecorationLine)).toBe(
      'none',
    );
    await link.focus();
    const focused = await link.evaluate((element) => getComputedStyle(element));
    expect(focused.textDecorationLine).toBe('underline');
    expect(focused.textDecorationColor).toBe(focused.color);
  });
});
