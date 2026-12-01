import type { ParseKeys } from 'i18next';
import { DEFAULT_LANGUAGE } from '@/i18n';
import { resolveRoute, type BreadcrumbItem, type TrailContext } from '@/lib/routeTable';
import { tabSegment } from './tabSegment';

export type { BreadcrumbItem };

export function breadcrumbItems(
  path: string,
  t: (key: ParseKeys) => string,
  account: TrailContext['entity'],
  locale: string = DEFAULT_LANGUAGE,
  search = '',
): BreadcrumbItem[] {
  const { page, params } = resolveRoute(path);
  const trail = page.trail(params, { t, entity: account, locale });
  const tab = page.queryTabs ? tabSegment(page.queryTabs, search, { t, entity: account }) : null;
  if (tab !== null) trail.push({ label: tab });
  return [{ label: t('breadcrumb.home'), href: '/' }, ...trail].map((entry, index) =>
    index === trail.length ? { ...entry, href: undefined } : entry,
  );
}

/**
 * Parent page of the current path: the last linked trail item that is not the page itself.
 * The "Paramètres" item stands for the settings tabs as a whole, so on any `/parameters/*` page it
 * is the page itself and the dashboard is the parent. `path` has no query: the default tab link of
 * a detail page is that same page.
 */
export function backTarget(items: BreadcrumbItem[], path: string): BreadcrumbItem | null {
  const inSettings = path.startsWith('/parameters/');
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index]!;
    if (!item.href || item.href === path) continue;
    if (inSettings && item.href.startsWith('/parameters/')) continue;
    return item;
  }
  return null;
}

/**
 * Back target of a detail page (account, instrument). The monthly budget and the annual report
 * have no arrow: the other months and years stay reachable from the page itself.
 */
export function detailBackTarget(items: BreadcrumbItem[], path: string): BreadcrumbItem | null {
  return resolveRoute(path).page.detail ? backTarget(items, path) : null;
}
