import { expect, type Page } from '@playwright/test';
import type { CatalogEntry } from './catalog';
import type { Fixtures } from './fixtures';
import { openBulkGoalConfirmation } from './bulk-goals';
import { parisToday } from './dates';
import { openMovementEditModal } from './edit-movement';
import { clickPageAction, settled, uniqueLabel } from './page';
import { openTakeoverModal } from './takeover';
import { openTransactionSplits } from './transaction-splits';

type Path = string | ((fixtures: Fixtures) => string);
type Steps = (page: Page) => Promise<unknown>;
type Extra = Pick<CatalogEntry, 'confirm' | 'audits' | 'movement'>;

/** A modal opened from `path`, once that page has settled. */
function modal(id: string, path: Path, steps: Steps, extra: Extra = {}): CatalogEntry {
  const route = typeof path === 'string' ? () => path : path;
  return {
    id,
    route,
    open: async (page, fixtures) => {
      await page.goto(route(fixtures));
      await settled(page);
      await steps(page);
      await settled(page);
    },
    ...extra,
  };
}

/** A modal whose opener navigates by itself. */
function selfOpened(id: string, path: string, steps: Steps, extra: Extra = {}): CatalogEntry {
  return {
    id,
    route: () => path,
    open: async (page) => {
      await steps(page);
      await settled(page);
    },
    ...extra,
  };
}

const click = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).click();

/** Opens the first row menu matching `actions`, then its first entry matching `item`. */
async function fromRowMenu(page: Page, actions: RegExp, item: RegExp) {
  const button = page.getByRole('button', { name: actions }).first();
  await expect(button).toBeVisible();
  await button.click();
  await page.getByRole('menuitem', { name: item }).first().click();
}

/** Contract sections are closed disclosures until opened. */
async function fromDisclosure(page: Page, summary: string, button: string) {
  await page.locator('summary', { hasText: summary }).click();
  await page.getByRole('button', { name: button, exact: true }).first().click();
}

async function first(page: Page, name: string) {
  const button = page.getByRole('button', { name, exact: true }).first();
  await expect(button).toBeVisible();
  await button.click();
}

async function continueToDetails(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Continuer', exact: true }).click();
  await settled(page);
  await expect(dialog.getByRole('button', { name: 'Enregistrer', exact: true })).toBeVisible();
}

async function accountStep(page: Page, step: 1 | 2 | 3) {
  await click(page, 'Nouveau compte');
  if (step === 1) return;
  await click(page, 'Continuer');
  if (step === 2) return;
  await page
    .getByRole('dialog')
    .getByLabel('Libellé', { exact: true })
    .fill(uniqueLabel('A11Y compte'));
  await page.getByLabel('Date d’ouverture').fill(parisToday());
  await click(page, 'Continuer');
}

async function transaction(page: Page) {
  await click(page, 'Nouvelle transaction');
}

const transactions = '/budget/transactions';
const portfolio = (tab: string) => (fixtures: Fixtures) => `${fixtures.portfolio}?tab=${tab}`;
const insurance = (tab: string) => (fixtures: Fixtures) => `${fixtures.insurance}?tab=${tab}`;
const a11y: Extra = { audits: ['a11y'] };

export const modalEntries: CatalogEntry[] = [
  modal(
    'settings report columns',
    '/parameters/interface',
    (page) => click(page, 'Modifier les colonnes'),
    { confirm: 'Enregistrer' },
  ),
  modal(
    'settings monthly display',
    '/parameters/interface',
    (page) => click(page, 'Modifier l’affichage'),
    { confirm: 'Enregistrer' },
  ),
  modal(
    'settings portfolio columns',
    '/parameters/interface',
    (page) =>
      page
        .getByRole('button', { name: /^Modifier : colonnes de/ })
        .first()
        .click(),
    { confirm: 'Enregistrer' },
  ),
  modal('catalog settings', '/parameters/catalog', (page) => click(page, 'Filtres du catalogue'), {
    confirm: 'Fermer',
  }),
  modal(
    'product model create',
    '/parameters/product-models',
    (page) => click(page, 'Nouveau modèle'),
    a11y,
  ),
  modal(
    'product model',
    '/parameters/product-models',
    async (page) => {
      await click(page, 'Nouveau modèle');
      await page.getByRole('button', { name: 'Créer son modèle' }).click();
    },
    { confirm: 'Créer le modèle', audits: ['layout'] },
  ),
  modal('transaction create', transactions, transaction, { confirm: 'Enregistrer' }),
  selfOpened('transaction split', transactions, openTransactionSplits, {
    confirm: 'Enregistrer',
  }),
  selfOpened(
    'transaction edit',
    transactions,
    (page) => openMovementEditModal(page, 'transaction'),
    { ...a11y, movement: 'transaction' },
  ),
  modal(
    'transaction error',
    transactions,
    async (page) => {
      await transaction(page);
      await click(page, 'Enregistrer');
    },
    a11y,
  ),
  modal(
    'bulk edit',
    transactions,
    async (page) => {
      await click(page, 'Sélectionner');
      await page.getByRole('checkbox', { name: 'Sélectionner les mouvements chargés' }).check();
      await page
        .getByRole('group', { name: 'Sélection de mouvements' })
        .getByRole('button', { name: 'Modifier', exact: true })
        .click();
      await page.getByRole('checkbox', { name: 'Modifier le libellé' }).check();
    },
    a11y,
  ),
  modal(
    'quick category',
    transactions,
    async (page) => {
      await transaction(page);
      const label = uniqueLabel('A11Y catégorie');
      await page.getByRole('combobox', { name: 'Catégorie', exact: true }).fill(label);
      await page.getByRole('option', { name: `Créer « ${label} »` }).click();
    },
    a11y,
  ),
  modal('transfer create', transactions, (page) => clickPageAction(page, 'Nouveau virement'), {
    confirm: 'Créer le virement',
  }),
  selfOpened('transfer edit', transactions, (page) => openMovementEditModal(page, 'transfer'), {
    ...a11y,
    movement: 'transfer',
  }),
  modal(
    'transfer error',
    transactions,
    async (page) => {
      await clickPageAction(page, 'Nouveau virement');
      await click(page, 'Créer le virement');
    },
    a11y,
  ),
  modal(
    'account transfer',
    (fixtures) => `${fixtures.account}?tab=operations`,
    async (page) => {
      await clickPageAction(page, 'Nouveau virement');
      await expect(page.getByLabel('Compte source')).toBeDisabled();
      await expect(page.getByLabel('Compte de destination')).toBeFocused();
    },
    { confirm: 'Créer le virement', audits: ['layout'] },
  ),
  modal('account step 1', '/accounts', (page) => accountStep(page, 1), { confirm: 'Continuer' }),
  modal('account step 2', '/accounts', (page) => accountStep(page, 2), a11y),
  modal('account step 3', '/accounts', (page) => accountStep(page, 3), a11y),
  modal(
    'account edit',
    '/accounts',
    (page) => fromRowMenu(page, /^Actions du compte/, /^Modifier/),
    a11y,
  ),
  modal('category create', '/budget/categories', (page) => click(page, 'Nouvelle catégorie'), {
    confirm: 'Enregistrer',
  }),
  modal(
    'category appearance',
    '/budget/categories',
    async (page) => {
      await click(page, 'Nouvelle catégorie');
      await page.getByRole('dialog').getByRole('tab', { name: 'Apparence' }).click();
    },
    a11y,
  ),
  modal(
    'category edit',
    '/budget/categories',
    (page) => fromRowMenu(page, /^Actions de la catégorie/, /^Modifier/),
    a11y,
  ),
  modal('goal create', '/goals', (page) => click(page, 'Nouvel objectif'), {
    confirm: 'Enregistrer',
  }),
  modal(
    'goal edit',
    '/goals',
    (page) => fromRowMenu(page, /^Actions de l’objectif/, /^Modifier l’objectif «/),
    a11y,
  ),
  selfOpened('bulk goal stop', '/budget', (page) => openBulkGoalConfirmation(page, 'stop'), {
    confirm: 'Arrêter',
  }),
  selfOpened('bulk goal delete', '/budget', (page) => openBulkGoalConfirmation(page, 'delete'), {
    confirm: 'Supprimer',
  }),
  modal('operation create', portfolio('operations'), (page) => first(page, 'Nouvelle opération'), {
    confirm: 'Enregistrer',
  }),
  modal(
    'operation edit',
    portfolio('operations'),
    (page) => fromRowMenu(page, /^Actions pour l’opération/, /^Modifier/),
    a11y,
  ),
  modal(
    'stacked instrument creation',
    portfolio('operations'),
    async (page) => {
      await click(page, 'Nouvelle opération');
      const parent = page.getByRole('dialog', { name: 'Nouvelle opération' });
      await parent.getByRole('combobox', { name: 'Type', exact: true }).selectOption('BUY');
      await parent
        .getByRole('combobox', { name: 'Instrument', exact: true })
        .fill('Missing audit instrument');
      await parent.getByRole('option', { name: 'Créer « Missing audit instrument »' }).click();
      await expect(
        page.getByRole('dialog', { name: 'Créer un instrument' }).getByLabel('ISIN'),
      ).toBeFocused();
    },
    { confirm: 'Enregistrer', audits: ['layout'] },
  ),
  selfOpened('takeover create', '/accounts', openTakeoverModal, {
    confirm: 'Enregistrer la reprise',
  }),
  modal(
    'valuation create',
    portfolio('valuations'),
    (page) => first(page, 'Nouvelle valorisation'),
    a11y,
  ),
  modal(
    'valuation details',
    portfolio('valuations'),
    async (page) => {
      await first(page, 'Nouvelle valorisation');
      await settled(page);
      await continueToDetails(page);
    },
    a11y,
  ),
  modal(
    'valuation by line',
    (fixtures) => fixtures.portfolio,
    async (page) => {
      await page.getByRole('button', { name: /^Actions du compte/ }).click();
      await page.getByRole('menuitem', { name: 'Nouvelle valorisation' }).click();
      await continueToDetails(page);
      await page.getByRole('radio', { name: 'Détail par ligne' }).check();
    },
    { confirm: 'Enregistrer', audits: ['layout'] },
  ),
  modal(
    'valuation replace',
    portfolio('valuations'),
    (page) => fromRowMenu(page, /^Actions pour la valorisation/, /^Remplacer/),
    a11y,
  ),
  modal(
    'insurance contract',
    insurance('contract'),
    (page) => first(page, 'Modifier le contrat'),
    a11y,
  ),
  modal(
    'insurance fee',
    insurance('contract'),
    (page) => fromDisclosure(page, 'Barèmes de frais', 'Ajouter un barème'),
    a11y,
  ),
  modal(
    'insurance rate',
    insurance('contract'),
    (page) => fromDisclosure(page, 'Taux des fonds en euros', 'Renseigner un taux'),
    a11y,
  ),
  modal(
    'insurance operation',
    insurance('operations'),
    (page) => first(page, 'Nouvelle opération'),
    a11y,
  ),
  modal(
    'insurance valuation',
    insurance('valuations'),
    (page) => first(page, 'Nouvelle valorisation'),
    a11y,
  ),
  modal(
    'insurance valuation details',
    insurance('valuations'),
    async (page) => {
      await first(page, 'Nouvelle valorisation');
      await settled(page);
      await continueToDetails(page);
    },
    a11y,
  ),
];
