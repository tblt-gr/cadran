import { apiPut } from './support/api';
import { navigateTo, settled } from './support/page';
import { expect, test } from './support/test';

const preferencesUrl = '/api/v1/reports/annual/preferences';

test('display choices edited in the settings are the ones the reports read', async ({ page }) => {
  await page.goto('/parameters/interface');
  await settled(page);
  const original = await (await page.request.get(preferencesUrl)).json();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Général',
    'Synthèse',
    'Rapports',
    'Budget mensuel',
    'Portefeuille',
    'Langue',
    'À propos',
  ]);
  const reports = page.getByRole('region', { name: 'Rapports' });
  const marks = reports.getByRole('checkbox', { name: /^Afficher les objectifs/ });

  try {
    await expect(reports.getByText(/colonnes? affichées? : /)).toBeVisible();
    // Controlled by the stored preference: it flips once the server has answered.
    await marks.click();
    await expect(marks).toBeChecked({ checked: !original.goalMarks });
    await expect(page.getByRole('status').filter({ hasText: 'enregistrée' })).toBeVisible();

    // Reached without a reload, the report shows the same state.
    await navigateTo(page, 'Budget');
    await page.getByRole('link', { name: 'Rapport', exact: true }).click();
    await settled(page);
    await expect(page.getByRole('button', { name: 'Repères d’objectifs' })).toHaveAttribute(
      'aria-pressed',
      String(!original.goalMarks),
    );

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/parameters/interface');
    await settled(page);
    const monthly = page.getByRole('region', { name: 'Budget mensuel' });
    await expect(monthly.getByText(/axes?, \d+ catégories? affichés/)).toBeVisible();
    await monthly.getByRole('button', { name: 'Modifier l’affichage' }).click();
    const dialog = page.getByRole('dialog', { name: 'Affichage de la synthèse' });
    await settled(page);
    // Outside a month every active category can be chosen.
    expect(await dialog.getByRole('checkbox').count()).toBeGreaterThan(0);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  } finally {
    const current = await (await page.request.get(preferencesUrl)).json();
    const restored = await apiPut(page.request, preferencesUrl, {
      ...original,
      version: current.version,
    });
    expect(restored.ok()).toBe(true);
  }
});
