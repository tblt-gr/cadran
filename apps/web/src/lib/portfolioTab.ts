import type { AccountKind } from '@cadran/api-client';
import type { ParseKeys } from 'i18next';

export type PortfolioTab =
  'positions' | 'operations' | 'valuations' | 'performance' | 'account' | 'contract';

const known: readonly PortfolioTab[] = [
  'positions',
  'operations',
  'valuations',
  'performance',
  'account',
  'contract',
];

/** Former securities contract links resolve to the account overview. */
export function tabForKind(tab: PortfolioTab, kind: AccountKind): PortfolioTab {
  return tab === 'contract' && kind !== 'INSURANCE_CONTRACT' ? 'account' : tab;
}

/** Account is the default; former cash and allocation links keep a useful destination. */
export function activeTab(search: string = window.location.search): PortfolioTab {
  const tab = new URLSearchParams(search).get('tab');
  if (tab === 'cash') return 'operations';
  if (tab === 'allocation') return 'positions';
  return known.find((id) => id === tab) ?? 'account';
}

/** Insurance names the positions tab after its supports. */
export function tabLabelKey(tab: PortfolioTab, kind?: AccountKind): ParseKeys {
  if (kind === 'INSURANCE_CONTRACT' && tab === 'positions')
    return `portfolio.account.tabs.insurance.${tab}`;
  return `portfolio.account.tabs.${tab}`;
}
