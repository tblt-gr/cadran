import { auditAccessibility } from './support/a11y';
import { settled } from './support/page';
import { expect, test } from './support/test';

const journeys = [
  '/',
  '/accounts',
  '/budget/transactions',
  '/budget',
  '/budget/:year',
  '/goals',
  '/investments',
  '/parameters/interface',
];

// The choice is rewritten on the way back, so the shared demo workspace keeps its dark default.
for (const [theme, accent] of [
  ['light', 'platine'],
  ['light', 'cyan'],
  ['light', 'azur'],
  ['dark', 'violet'],
] as const) {
  test(`journeys stay readable in ${theme} with ${accent}`, async ({ page }, testInfo) => {
    test.slow();
    await page.route('**/api/v1/interface-preferences', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), theme, accent } });
    });
    const year = new Date().getFullYear();

    for (const [index, journey] of journeys.entries()) {
      await page.goto(journey.replace(':year', String(year)));
      // Goal marks name their buttons once their own read answers, after the skeletons left.
      await page.waitForLoadState('networkidle');
      await settled(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('html')).toHaveAttribute('data-accent', accent);
      await auditAccessibility(page);
      await page.screenshot({ path: testInfo.outputPath(`${theme}-${accent}-${index}.png`) });
    }
  });
}

for (const [accent, channels] of [
  ['platine', '236, 224, 209'],
  ['violet', '183, 156, 245'],
] as const) {
  test(`the dark light follows the ${accent} accent`, async ({ page }) => {
    await page.route('**/api/v1/interface-preferences', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), theme: 'dark', accent },
      });
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await settled(page);

    const light = await page.evaluate(
      () => getComputedStyle(document.documentElement).backgroundImage,
    );
    expect(light).toContain(`rgba(${channels}, 0.0`);
  });
}

test('the mirrored theme is painted before the application starts', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cadran.theme', 'light');
    localStorage.setItem('cadran.accent', 'azur');
  });
  // Without the application bundle, only the head script can have set the attributes.
  await page.route('**/assets/*.js', (route) => route.abort());

  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'azur');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f4f4f6');
});

test('the interface settings offer three theme tiles and six colours', async ({ page }) => {
  await page.goto('/parameters/interface');
  await page.waitForLoadState('networkidle');
  await settled(page);

  const themes = page.getByRole('group', { name: 'Thème' });
  await expect(themes.getByRole('radio')).toHaveCount(3);
  await expect(
    page.getByRole('group', { name: 'Couleur principale' }).getByRole('radio'),
  ).toHaveCount(6);
  await expect(themes.getByRole('radio', { name: 'Sombre' })).toBeChecked();
});
