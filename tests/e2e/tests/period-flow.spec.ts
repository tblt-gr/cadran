import { auditAccessibility } from './support/a11y';
import { auditLayout } from './support/audit';
import { withViewport } from './support/context';
import { parisToday } from './support/dates';
import { settled } from './support/page';
import { expect, test } from './support/test';

const year = () => parisToday().slice(0, 4);

for (const [name, route, title] of [
  ['annual', () => `/budget/${year()}`, 'Flux de l’année'],
  ['multi-year', () => `/budget/${year()}?view=multi`, 'Flux de la période'],
] as const) {
  test(`the ${name} flow switches to the monthly average and keeps it on reload`, async ({
    page,
  }) => {
    await page.goto(route());
    await settled(page);
    const card = page.getByRole('region', { name: title, exact: true });
    await card.scrollIntoViewIfNeeded();
    const average = card.getByRole('button', { name: 'Moyenne mensuelle' });
    await average.click();
    await expect(page).toHaveURL(/flow=average/);
    await expect(
      card.getByText(/Moyenne sur \d+ mois\.|Moyenne mensuelle, de/).first(),
    ).toBeVisible();

    await page.reload();
    await settled(page);
    await card.scrollIntoViewIfNeeded();
    await expect(average).toHaveAttribute('aria-pressed', 'true');
    await auditAccessibility(page);
  });
}

test('the period flow card passes the touch audit at 360 px', async ({ browser }, testInfo) => {
  await withViewport(browser, { width: 360, height: 900, touch: true }, async (page) => {
    await page.goto(`/budget/${year()}?flow=average`);
    await settled(page);
    const card = page.getByRole('region', { name: 'Flux de l’année', exact: true });
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByText(/Moyenne sur \d+ mois\./)).toBeVisible();
    await card.screenshot({ path: testInfo.outputPath('period-flow-360.png') });
    expect(await auditLayout(page, true, 'section.card:has([aria-pressed])')).toEqual([]);
    await auditAccessibility(page);
  });
});
