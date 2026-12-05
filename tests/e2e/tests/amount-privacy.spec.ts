import { expect, test } from './support/test';
import { auditAccessibility } from './support/a11y';
import { auditLayout } from './support/audit';
import { settled } from './support/page';

test.describe('amount privacy', () => {
  for (const width of [360, 1280])
    test.describe(`viewport ${width}px`, () => {
      test.use({ hasTouch: width === 360 });
      test(`hides every amount, survives reload and reveals at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(
          width === 360,
        );
        await page.goto('/');
        await settled(page);

        const netWorth = page.getByRole('region', { name: 'Patrimoine net' });
        await expect(netWorth).toContainText('€');

        // A toggle must not remount the page: the marked node and the scroll position stay.
        const main = page.locator('main');
        await main.evaluate((node) => node.setAttribute('data-probe', '1'));
        if (width === 360) await page.evaluate(() => window.scrollBy(0, 120));
        const scrollY = await page.evaluate(() => window.scrollY);
        if (width === 360) expect(scrollY).toBe(120);
        const expectSamePage = async () => {
          await expect(page.locator('main[data-probe="1"]')).toHaveCount(1);
          expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
        };

        const stored = () =>
          page.waitForResponse(
            (response) =>
              response.url().endsWith('/api/v1/interface-preferences') &&
              response.request().method() === 'PUT' &&
              response.ok(),
          );
        await Promise.all([
          stored(),
          page.getByRole('button', { name: 'Masquer les montants' }).click(),
        ]);
        const toggle = page.getByRole('button', { name: 'Afficher les montants' });
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        await expect(toggle).toBeFocused();
        await expect(netWorth).not.toContainText('€');
        await expect(netWorth).toContainText('••••••');
        await expect(netWorth.locator('[data-chart-point]')).toHaveCount(0);
        await expect(netWorth.getByRole('table', { includeHidden: true })).toContainText(
          'Montant masqué',
        );
        await expect(netWorth.locator('[data-tone]')).toHaveCount(0);
        await expectSamePage();

        await Promise.all([stored(), toggle.click()]);
        const shownToggle = page.getByRole('button', { name: 'Masquer les montants' });
        await expect(shownToggle).toBeFocused();
        await expect(netWorth).toContainText('€');
        await expectSamePage();
        await Promise.all([stored(), shownToggle.click()]);
        await expect(netWorth).not.toContainText('€');

        await page.reload();
        await settled(page);
        await expect(page.getByRole('region', { name: 'Patrimoine net' })).not.toContainText('€');

        // The mode is global: another screen shows no amount either.
        await page.goto('/accounts');
        await settled(page);
        await expect(page.locator('main')).not.toContainText(/\d[,.]\d{2}\s*€/);
        await expect(page.locator('main [data-sign]')).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Compte-titres', exact: true })).toBeVisible();
        await page.getByRole('link', { name: 'Compte-titres', exact: true }).focus();
        await page.keyboard.press('Enter');
        await settled(page);
        await page
          .getByRole('navigation', { name: 'Sections du portefeuille' })
          .getByRole('link', { name: 'Opérations' })
          .click();
        await settled(page);
        await page.getByRole('button', { name: 'ETF Monde Démo', exact: true }).first().focus();
        await page.keyboard.press('Enter');
        const detail = page.getByRole('dialog', { name: /^Opération :/ });
        await expect(detail).toBeVisible();
        await expect(detail).toContainText('Montant masqué');
        await expect(detail).not.toContainText(/\d[,.]\d{2}\s*(€|EUR)/);
        await auditAccessibility(page);
        expect(await auditLayout(page, width === 360)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(detail).toBeHidden();

        await page.goto('/');
        await settled(page);
        await Promise.all([
          stored(),
          page.getByRole('button', { name: 'Afficher les montants' }).click(),
        ]);
        await expect(page.getByRole('region', { name: 'Patrimoine net' })).toContainText('€');
        await expect(page.locator('[data-chart-point]').first()).toBeVisible();
      });
    });

  test('paints no amount while the preferences are unread on a new device', async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/v1/interface-preferences', async (route) => {
      await held;
      await route.continue();
    });
    // A browser holding no mirror of the choice.
    await page.addInitScript(() => localStorage.removeItem('cadran.amountsHidden.mirror'));
    await page.goto('/');

    const netWorth = page.getByRole('region', { name: 'Patrimoine net' });
    await expect(netWorth).toContainText('••••••');
    await expect(page.locator('main')).not.toContainText(/\d[,.]\d{2}\s*€/);

    release();
    await expect(netWorth).toContainText('€');
  });
});
