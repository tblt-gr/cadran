import type { MonthlyFlow } from '@cadran/api-client';
import type { Locator, Page } from '@playwright/test';
import { auditAccessibility } from './support/a11y';
import { auditLayout } from './support/audit';
import { withViewport } from './support/context';
import { parisMonthsAgo } from './support/dates';
import { settled } from './support/page';
import { expect, test } from './support/test';

const previousMonth = () => `/budget/${parisMonthsAgo(1).replace('-', '/')}`;
const CHART = 'Flux des revenus vers les dépenses et l’épargne du mois';
const LIST = 'Flux du mois par catégorie';

const category = (index: number) => `00000000-0000-7000-8000-${String(index).padStart(12, '0')}`;
const metric = (value: string) => ({ value, assetCode: 'EUR', reason: null });
const node = (
  id: string,
  columnIndex: number,
  kind: MonthlyFlow['nodes'][number]['kind'],
  label: string,
  index: number | null = null,
  color: string | null = null,
) => ({ id, columnIndex, kind, label, color, categoryId: index === null ? null : category(index) });
const link = (source: string, target: string, amount: string) => ({ source, target, amount });

/** The demo ledger has no sub-category: a three-level month with long names, served in its place. */
const deepFlow: MonthlyFlow = {
  month: '2026-01',
  periodStart: '2026-01-01',
  periodEnd: '2026-01-31',
  axis: null,
  state: 'COMPLETE',
  quality: 'CURRENT',
  pendingCount: 0,
  includesUpcoming: false,
  upcomingCount: 0,
  savingsTransfersExceed: false,
  total: { income: metric('4000.00'), expenses: metric('2500.00'), balance: metric('1500.00') },
  nodes: [
    node('i:salary', 0, 'INCOME', 'Salaire et primes', 1, '#2E7D5B'),
    node('total', 1, 'TOTAL', 'Revenus'),
    node('e:home', 2, 'EXPENSE', 'Logement et charges', 2, '#AA5500'),
    node('e:rent', 3, 'EXPENSE', 'Loyer', 3, '#AA5500'),
    node('e:energy', 3, 'EXPENSE', 'Énergie', 4, '#AA5500'),
    node('e:power', 4, 'EXPENSE', 'Électricité', 5, '#AA5500'),
    node('e:food', 2, 'EXPENSE', 'Alimentation et courses du quotidien', 6, '#336699'),
    node('e:others:root', 2, 'EXPENSE', 'Autres'),
    node('savings', 2, 'SAVINGS', 'Épargne'),
    node('s:livret', 3, 'SAVINGS', 'Livret A'),
    node('s:remainder', 3, 'SAVINGS', 'Reste sur le compte courant'),
  ],
  links: [
    link('i:salary', 'total', '4000.00'),
    link('total', 'e:home', '1500.00'),
    link('e:home', 'e:rent', '1200.00'),
    link('e:home', 'e:energy', '300.00'),
    link('e:energy', 'e:power', '300.00'),
    link('total', 'e:food', '950.00'),
    link('total', 'e:others:root', '50.00'),
    link('total', 'savings', '1500.00'),
    link('savings', 's:livret', '900.00'),
    link('savings', 's:remainder', '600.00'),
  ],
  mergedCategories: [
    { nodeId: 'e:others:root', categoryId: category(7), label: 'Timbres', amount: '30.00' },
    { nodeId: 'e:others:root', categoryId: category(8), label: 'Presse', amount: '20.00' },
  ],
};

/** Opens the month and brings the card into view: it requests nothing before that. */
async function openFlow(page: Page) {
  await page.goto(previousMonth());
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await settled(page);
  const card = page.getByRole('region', { name: 'Flux du mois', exact: true });
  await card.scrollIntoViewIfNeeded();
  return card;
}

async function serveDeepFlow(page: Page) {
  await page.route('**/api/v1/reports/monthly/flows**', (route) =>
    route.fulfill({ json: deepFlow }),
  );
}

test('the flow card draws the month of the server and repeats its figures in a hidden table', async ({
  page,
}, testInfo) => {
  const card = await openFlow(page);
  await expect(card.getByRole('group', { name: CHART })).toBeVisible();
  await expect(card.getByRole('link').first()).toBeVisible();
  await expect(card.locator('details')).toHaveCount(0);
  const table = card.getByRole('table', { name: 'Chaque flux du mois, de sa source à sa cible' });
  await expect(table).toBeAttached();
  await expect(table.locator('xpath=..')).toHaveCSS('clip-path', 'inset(50%)');
  expect(await table.getByRole('row').count()).toBeGreaterThan(1);
  await auditAccessibility(page);
  await card.screenshot({ path: testInfo.outputPath('flow-server.png') });
});

test('a node expands and collapses by keyboard and keeps focus', async ({ page }, testInfo) => {
  await serveDeepFlow(page);
  const card = await openFlow(page);
  const chart = card.getByRole('group', { name: CHART });
  const home = chart.getByRole('button', { name: /^Logement et charges/ });
  await expect(home).toHaveAttribute('aria-expanded', 'true');
  await card.screenshot({ path: testInfo.outputPath('flow-deep.png') });

  // The sources, then an unnamed junction, and the savings in the column of the level 1 categories.
  await expect(chart.getByText(/Salaire et p/)).toHaveCount(1);
  const left = async (name: string) =>
    Number(
      await chart
        .locator('text')
        .filter({ hasText: new RegExp(name) })
        .first()
        .getAttribute('x'),
    );
  await expect(chart.getByText('Revenus')).toHaveCount(0);
  expect(await left('Salaire et p')).toBeLessThan(await left('Épargne'));
  expect(await left('Épargne')).toBeLessThan(await left('Loyer'));
  // The savings split by account sit after the savings, labelled by name only.
  expect(await left('Épargne')).toBeLessThan(await left('Livret A'));
  await expect(chart.getByText('Livret A', { exact: true })).toBeVisible();

  // The figure shows in the tooltip of the focused node.
  await home.focus();
  await expect(card.locator('[role="tooltip"]')).toContainText(/Logement et charges/);
  await page.keyboard.press('Enter');
  await expect(home).toHaveAttribute('aria-expanded', 'false');
  await expect(home).toBeFocused();
  await expect(chart.getByText('Loyer')).toHaveCount(0);

  await page.keyboard.press('Enter');
  await expect(home).toHaveAttribute('aria-expanded', 'true');
  await expect(home).toBeFocused();
  await expect(chart.getByText('Loyer')).toBeVisible();
  await auditAccessibility(page);
});

test('the unit of the node titles switches to percent and survives a reload', async ({ page }) => {
  await serveDeepFlow(page);
  const card = await openFlow(page);
  const chart = card.getByRole('group', { name: CHART });
  const tooltip = (scope: Locator) => scope.locator('[role="tooltip"]');
  const homeNode = (scope: Locator) =>
    scope.getByRole('group', { name: CHART }).getByRole('button', { name: /^Logement/ });
  await homeNode(card).focus();
  await expect(tooltip(card)).toContainText(/1\s?500,00\s€/);

  await card.getByRole('button', { name: 'Parts des revenus en pourcentage' }).click();
  await expect(page).toHaveURL(/flowUnit=percent/);
  await homeNode(card).focus();
  await expect(tooltip(card)).toContainText(/37,50\s%/);

  await page.reload();
  const reloaded = page.getByRole('region', { name: 'Flux du mois', exact: true });
  await reloaded.scrollIntoViewIfNeeded();
  await homeNode(reloaded).focus();
  await expect(tooltip(reloaded)).toContainText(/37,50\s%/);
  await auditAccessibility(page);
});

for (const width of [360, 768]) {
  test(`the flow card passes the touch audits at ${width} px`, async ({ browser }, testInfo) => {
    await withViewport(browser, { width, height: 900, touch: true }, async (page) => {
      await serveDeepFlow(page);
      const card = await openFlow(page);
      const drawing =
        width < 768
          ? card.getByRole('list', { name: LIST })
          : card.getByRole('group', { name: CHART });
      await expect(drawing.getByRole('button').first()).toBeVisible();
      await expect(drawing.getByRole('link', { name: /Salaire et primes/ })).toBeVisible();
      await card.screenshot({ path: testInfo.outputPath(`flow-${width}.png`) });
      expect(await auditLayout(page, true, '[aria-labelledby="monthly-flow-title"]')).toEqual([]);
      await auditAccessibility(page);
    });
  });
}
