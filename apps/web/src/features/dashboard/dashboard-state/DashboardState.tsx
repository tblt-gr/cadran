import { QueryState } from '@/components/ui/query-state/QueryState';
import { useTranslation } from 'react-i18next';

interface DashboardStateProps {
  kind: 'error' | 'unauthorized';
  onRetry: () => void;
}

/**
 * What the net-worth cards show when the figure cannot be read: an outage or
 * a caller attached to no workspace (loading is the page skeleton's job). Each
 * is named; none of them borrows the shape of a zero.
 */
export function DashboardState({ kind, onRetry }: DashboardStateProps) {
  const { t } = useTranslation();

  return (
    <QueryState
      kind={kind}
      title={t(
        kind === 'unauthorized' ? 'dashboard.netWorth.unauthorized.title' : 'states.error.title',
      )}
      description={t(
        kind === 'unauthorized'
          ? 'dashboard.netWorth.unauthorized.description'
          : 'states.error.description',
      )}
      onRetry={onRetry}
    />
  );
}
