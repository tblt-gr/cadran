import type { Page } from '@playwright/test';
import { modalEntries } from './catalog-modals';
import { routeEntries } from './catalog-routes';
import type { Fixtures } from './fixtures';

export type Audit = 'layout' | 'a11y';

export interface CatalogEntry {
  id: string;
  route(fixtures: Fixtures): string;
  /** Present on a modal: opens it from a blank page. */
  open?(page: Page, fixtures: Fixtures): Promise<void>;
  /** Accessible name of the action that confirms a modal, read by the layout audit. */
  confirm?: string | RegExp;
  /** An edition of a movement, which has its own, stricter layout audit. */
  movement?: 'transaction' | 'transfer';
  /** The only audit covering the screen; both do when absent. */
  audits?: Audit[];
}

/** Every screen and modal the two audits cover: adding or removing one is one edit. */
export const catalog: CatalogEntry[] = [...routeEntries, ...modalEntries];

const audited = (audit: Audit) => (entry: CatalogEntry) => entry.audits?.includes(audit) ?? true;

export const auditedRoutes = (audit: Audit) =>
  catalog.filter((entry) => !entry.open).filter(audited(audit));

export const auditedModals = (audit: Audit) =>
  catalog.filter((entry) => entry.open).filter(audited(audit));

export function openCatalogModal(page: Page, id: string, fixtures: Fixtures): Promise<void> {
  const entry = catalog.find((candidate) => candidate.id === id);
  if (!entry?.open) throw new Error(`Unknown audited modal: ${id}`);
  return entry.open(page, fixtures);
}
