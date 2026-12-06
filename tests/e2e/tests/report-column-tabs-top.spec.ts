import { withViewport } from './support/context';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { settled } from './support/page';

const picker = (page: Page) => page.getByRole('dialog', { name: 'Colonnes du rapport' });

/** Distance between the top of the choices area and the first visible row of the open tab. */
async function measure(page: Page) {
  return picker(page).evaluate((dialog) => {
    const panel = dialog.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!;
    const actions = dialog.querySelector<HTMLElement>('[data-modal-actions]')!;
    const first = panel.querySelector<HTMLElement>('input, button, p, li')!;
    const selected = dialog.querySelector<HTMLElement>('#selected-columns-title')!;
    const tabList = dialog.querySelector<HTMLElement>('[role="tablist"]')!;
    return {
      gap: first.getBoundingClientRect().top - panel.getBoundingClientRect().top,
      selectedGap: selected.getBoundingClientRect().top - tabList.getBoundingClientRect().top,
      footer: Math.round(actions.getBoundingClientRect().top),
      dialogHeight: Math.round(dialog.getBoundingClientRect().height),
    };
  });
}

async function checkTabs(page: Page) {
  await page.goto('/budget/2026');
  await settled(page);
  await page.getByRole('button', { name: 'Colonnes', exact: true }).click();
  // The dialog slides in: measure it at rest.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null))),
  );
  const tabs = ['Indicateurs', 'Axe', 'Catégories', 'Comptes', 'Groupes'];
  const footers = new Set<number>();
  const heights = new Set<number>();
  for (const name of tabs) {
    await picker(page).getByRole('tab', { name, exact: true }).click();
    await expect(picker(page).getByRole('tabpanel')).toBeVisible();
    const m = await measure(page);
    expect(m.gap, name).toBeLessThan(32);
    if (page.viewportSize()!.width > 768) expect(m.selectedGap, name).toBeLessThan(4);
    footers.add(m.footer);
    heights.add(m.dialogHeight);
  }
  expect(footers.size).toBe(1);
  expect(heights.size).toBe(1);
}

test('every tab of the report columns modal starts at the top and keeps the footer still', async ({
  page,
}) => {
  await checkTabs(page);
});

test('the same holds at 360 px', async ({ browser }) => {
  await withViewport(browser, { width: 360, height: 740, touch: true }, checkTabs);
});
