import { activeAccountTab } from '@/lib/accountTab';
import { activeTab, tabForKind, tabLabelKey } from '@/lib/portfolioTab';
import type { TrailContext } from '@/lib/routeTable';

/** The `?tab=` segment of a detail page; null on the default tab, which adds nothing. */
export function tabSegment(
  queryTabs: 'account' | 'portfolio',
  search: string,
  { t, entity }: Pick<TrailContext, 't' | 'entity'>,
): string | null {
  if (queryTabs === 'account') {
    const tab = activeAccountTab(search);
    return tab === 'account' ? null : t(`accounts.detail.navigation.${tab}`);
  }
  const kind = entity?.kind;
  let tab = activeTab(search);
  // Until the kind is known, a contract link cannot be told from a former securities one.
  if (kind) tab = tabForKind(tab, kind);
  else if (tab === 'contract') return null;
  return tab === 'account' ? null : t(tabLabelKey(tab, kind));
}
