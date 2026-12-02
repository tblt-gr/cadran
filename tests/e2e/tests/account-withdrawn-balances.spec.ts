import { expect, test } from './support/test';
import { resolveFixtures } from './support/fixtures';
import { settled } from './support/page';

const snapshot = {
  id: '00000000-0000-7000-8000-0000000000b1',
  accountId: '00000000-0000-7000-8000-0000000000c1',
  asOf: '2026-01-15',
  amount: { value: '100.00', assetCode: 'EUR' },
  source: 'MANUAL',
  reconciliationStatus: 'UNRECONCILED',
  comment: null,
  active: true,
  version: 1,
  recordedAt: '2026-01-16T09:00:00+00:00',
  supersededAt: null,
};
const withdrawn = {
  ...snapshot,
  id: '00000000-0000-7000-8000-0000000000b2',
  asOf: '2025-12-31',
  active: false,
};

for (const width of [1440, 360]) {
  test(`withdrawn balances stay hidden until the eye button shows them at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const fixtures = await resolveFixtures(page);
    await page.route('**/api/v1/accounts/*/balances?*', (route) =>
      route.fulfill({ json: { items: [snapshot, withdrawn], page: 1, pageSize: 100, total: 2 } }),
    );
    await page.goto(fixtures.account);
    await settled(page);
    await page
      .getByRole('navigation', { name: 'Sections du compte' })
      .getByRole('link', { name: 'Solde' })
      .click();
    await settled(page);

    const hidden = page.getByRole('button', { name: 'Actions pour le relevé du 31/12/2025' });
    await expect(
      page.getByRole('button', { name: 'Actions pour le relevé du 15/01/2026' }),
    ).toBeVisible();
    await expect(hidden).toHaveCount(0);

    // Keyboard only, with both activation keys.
    const toggle = page.getByRole('button', { name: 'Afficher les soldes retirés' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.focus();
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(hidden).toBeVisible();
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(hidden).toHaveCount(0);

    // The toggle sits on the line of the record button.
    const record = page.getByRole('button', { name: 'Enregistrer un solde' });
    const [recordBox, toggleBox] = [await record.boundingBox(), await toggle.boundingBox()];
    expect(
      Math.abs(recordBox!.y + recordBox!.height / 2 - (toggleBox!.y + toggleBox!.height / 2)),
    ).toBeLessThanOrEqual(1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
