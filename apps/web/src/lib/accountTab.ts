export type AccountTab = 'account' | 'balance' | 'operations';

/** The tab the address selects; a month means operations. Shared by the page and the breadcrumb. */
export function activeAccountTab(search: string = window.location.search): AccountTab {
  const params = new URLSearchParams(search);
  if (params.get('tab') === 'operations' || params.has('month')) return 'operations';
  return params.get('tab') === 'balance' ? 'balance' : 'account';
}
