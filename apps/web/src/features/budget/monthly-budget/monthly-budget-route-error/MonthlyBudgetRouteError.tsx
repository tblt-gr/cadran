import { useTranslation } from 'react-i18next';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import { QueryState } from '@/components/ui/query-state/QueryState';

export function MonthlyBudgetRouteError({
  kind,
  href,
}: {
  kind: 'future' | 'invalid';
  href: string;
}) {
  const { t } = useTranslation();
  return (
    <QueryState
      kind="error"
      title={t(
        kind === 'future'
          ? 'budget.monthly.route.futureTitle'
          : 'budget.monthly.route.invalidTitle',
      )}
      description={t(
        kind === 'future'
          ? 'budget.monthly.route.futureDescription'
          : 'budget.monthly.route.invalidDescription',
      )}
      action={
        <a
          className="secondary-action"
          href={href}
          onClick={(event) => handleClientNavigation(event, href)}
        >
          {t('budget.monthly.route.recover')}
        </a>
      }
    />
  );
}
