import type { Account } from '@cadran/api-client';
import { useMemo } from 'react';
import { useHeaderTitle } from '@/components/layout/header/HeaderTitleContext';
import { ClosedAccountSubtitle } from './closed-account-subtitle/ClosedAccountSubtitle';

/**
 * Publishes the account name as the page title, and under it the day a closed account closed;
 * institution and product live in the identity panel.
 */
export function useAccountHeader(path: string, account: Account | undefined) {
  const closedOn = account?.status === 'CLOSED' ? account.closedOn : null;
  const subtitle = useMemo(
    () => (closedOn ? <ClosedAccountSubtitle closedOn={closedOn} /> : undefined),
    [closedOn],
  );
  useHeaderTitle(path, account?.label ?? null, subtitle);
}
