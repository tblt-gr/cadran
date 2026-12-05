import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Waits until no skeleton block is left and no region or status still announces itself as busy.
 * Every spec calls it before acting, because a skeleton keeps its controls disabled.
 */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('[data-skeleton]')).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/** Opens a page from the main navigation, the way a user reaches it. */
export async function navigateTo(page: Page, label: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: label, exact: true })
    .click();
  await settled(page);
}

/** A label no earlier run used, so a spec can find the rows it created. */
export function uniqueLabel(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}`;
}

/**
 * The movements carrying `label` in the day-grouped transaction list. A movement is a list item;
 * the day item that wraps it also holds a heading, so excluding headings keeps one match per row.
 */
export function movementRows(page: Page, label: string | RegExp): Locator {
  return page
    .getByRole('listitem')
    .filter({ hasText: label })
    .filter({ hasNot: page.getByRole('heading') });
}

/** Picks an account in a select whose options read `Name - balance`. */
export async function selectAccount(select: Locator, name: string): Promise<void> {
  const option = select.locator('option', { hasText: new RegExp(`^${name}( · |$)`) }).first();
  await select.selectOption((await option.getAttribute('value'))!);
}

/** The text of an account option, which carries its balance after the name. */
export const accountOptionText = (name: string): RegExp => new RegExp(`^${name}( · .*)?$`);

/**
 * Clicks a page action by its name. On a phone only the first action of a page stays on the title
 * line; the others sit in the "Autres actions de la page" menu, opened first.
 */
export async function clickPageAction(page: Page, name: string): Promise<void> {
  const action = page.getByRole('button', { name, exact: true });
  const menuButton = page.getByRole('button', { name: 'Autres actions de la page', exact: true });
  await expect(action.or(menuButton).first()).toBeVisible();
  if (await action.isVisible()) {
    await action.click();
    return;
  }
  await menuButton.click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

/**
 * Shows this page in `language` without changing the shared demo workspace: the mirror the first
 * paint reads, and the stored preference the application applies over it. Call
 * `page.unrouteAll({ behavior: 'ignoreErrors' })` before closing a context early.
 */
export async function readInLanguage(page: Page, language: string): Promise<void> {
  await page.addInitScript((value) => localStorage.setItem('cadran.language', value), language);
  await page.route('**/api/v1/interface-preferences', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), language } });
  });
}
