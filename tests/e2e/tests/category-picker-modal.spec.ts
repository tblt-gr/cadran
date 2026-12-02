import { withViewport } from './support/context';
import { expect, test } from './support/test';
import { settled } from './support/page';
import { auditLayout } from './support/audit';
import { auditAccessibility } from './support/a11y';
import { openMovementEditModal } from './support/edit-movement';

for (const kind of ['transaction', 'category', 'transaction edit'] as const) {
  test(`${kind} modal category control has a mobile touch target`, async ({ browser }) => {
    await withViewport(browser, { width: 360, height: 740, touch: true }, async (page) => {
      if (kind === 'transaction edit') {
        await openMovementEditModal(page, 'transaction');
      } else {
        await page.goto(kind === 'transaction' ? '/budget/transactions' : '/budget/categories');
        await settled(page);
        await page
          .getByRole('button', {
            name: kind === 'transaction' ? 'Nouvelle transaction' : 'Nouvelle catégorie',
          })
          .click();
      }
      const dialog = page.getByRole('dialog').last();
      await dialog.evaluate((element) => element.setAttribute('data-touch-audit', ''));
      expect(await auditLayout(page, true, '[data-touch-audit]')).toEqual([]);
    });
  });
}

test('goal modal category control has a mobile touch target', async ({ browser }) => {
  await withViewport(browser, { width: 360, height: 740, touch: true }, async (page) => {
    await page.goto('/goals');
    await settled(page);
    await page.getByRole('button', { name: 'Nouvel objectif', exact: true }).click();
    await settled(page);
    const dialog = page.getByRole('dialog', { name: 'Nouvel objectif', exact: true });
    await dialog
      .getByRole('combobox', { name: 'Indicateur', exact: true })
      .selectOption('CATEGORY_SPENDING');
    await dialog.evaluate((element) => element.setAttribute('data-touch-audit', ''));
    expect(await auditLayout(page, true, '[data-touch-audit]')).toEqual([]);
  });
});

for (const width of [360, 1280]) {
  test(`transaction analytic axes span the form at ${width}px`, async ({ browser }) => {
    await withViewport(browser, { width, height: 800 }, async (page) => {
      await page.goto('/budget/transactions');
      await settled(page);
      await page.getByRole('button', { name: 'Nouvelle transaction' }).click();
      const dialog = page.getByRole('dialog', { name: 'Nouvelle transaction' });
      const picker = dialog.getByRole('combobox', { name: 'Catégorie' });
      await picker.fill('Courses');
      await dialog.getByRole('option', { name: 'Courses', exact: true }).click();
      const axes = dialog.locator('details').filter({ hasText: 'Axes analytiques' });
      const fields = dialog.locator('[data-form-content]');
      const formBox = await fields.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const start = parseFloat(style.paddingLeft);
        const end = parseFloat(style.paddingRight);
        return { x: box.x + start, width: box.width - start - end };
      });
      for (const open of [false, true]) {
        if (open) await axes.locator('summary').click();
        const axesBox = (await axes.boundingBox())!;
        expect(Math.abs(axesBox.x - formBox.x)).toBeLessThan(1);
        expect(Math.abs(axesBox.width - formBox.width)).toBeLessThan(1);
      }
      await expect(axes.getByRole('checkbox')).toHaveCount(6);
      await auditAccessibility(page);
    });
  });

  test(`recurrence category picker keeps its selected label inside the tag at ${width}px`, async ({
    browser,
  }) => {
    await withViewport(browser, { width, height: 800, touch: width === 360 }, async (page) => {
      await page.goto('/budget/recurrences');
      await settled(page);
      await page.getByRole('button', { name: 'Nouvelle récurrence' }).click();
      const dialog = page.getByRole('dialog', { name: 'Nouvelle récurrence' });
      const picker = dialog.getByRole('combobox', { name: 'Catégorie' });
      const control = picker.locator('xpath=../..');
      const initialHeight = (await control.boundingBox())!.height;
      if (width === 360) {
        const empty = (await picker.boundingBox())!;
        expect(empty.width).toBeGreaterThanOrEqual(44);
        expect(empty.height).toBeGreaterThanOrEqual(44);
      }
      await picker.click({ timeout: 5000 });
      const choices = dialog.getByRole('listbox', { name: 'Catégorie' }).getByRole('option');
      await expect.poll(() => choices.count()).toBeGreaterThan(1);
      await choices.nth(1).click({ timeout: 5000 });
      await expect(picker).not.toHaveValue('');
      expect(Math.abs((await control.boundingBox())!.height - initialHeight)).toBeLessThan(1);
      const input = await picker.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const tag = element.parentElement!.getBoundingClientRect();
        return { height: box.height, tagHeight: tag.height };
      });
      expect(input.height).toBeLessThanOrEqual(input.tagHeight);
      if (width === 360) expect(input.height).toBeGreaterThanOrEqual(44);
      await picker.fill('recherche');
      await expect(picker).toHaveValue('recherche');
      expect(Math.abs((await control.boundingBox())!.height - initialHeight)).toBeLessThan(1);
      await picker.press('Escape');
      expect(Math.abs((await control.boundingBox())!.height - initialHeight)).toBeLessThan(1);
    });
  });
}
