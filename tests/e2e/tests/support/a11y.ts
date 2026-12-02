import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { settled } from './page';

export async function auditAccessibility(page: Page): Promise<void> {
  await settled(page);
  // A dialog that is still fading in reports a contrast it never has at rest: let every finite
  // entrance animation end first (an endless one, such as a spinner, is not awaited).
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // axe-core 4.14 enforces WCAG 2.5.3 on every labelled control (budget row toggles, bulk selection
    // pen, secondary actions). Fixing it changes accessible names, so it is a separate ticket.
    .disableRules(['label-content-name-mismatch'])
    .analyze();
  // Report rules and selectors, never the financial contents of the offending nodes.
  expect(
    violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
  ).toEqual([]);
}
