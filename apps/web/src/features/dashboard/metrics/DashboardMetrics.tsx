import { useTranslation } from 'react-i18next';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useInterfacePreferences } from '@/features/settings/interface/useInterfacePreferences';
import { useDashboardPins } from '@/features/pins/useDashboardPins';
import { withoutPin } from '@/features/pins/dashboardPins';
import { EmptyPinnedCards } from './EmptyPinnedCards';
import { GoalMetricCard } from './GoalMetricCard';
import { IndicatorMetricCard } from './IndicatorMetricCard';
import { MetricCard } from './MetricCard';
import { PinnedCardsError } from './PinnedCardsError';

const LOADING_CARDS = [
  { icon: 'arrow-down', tone: 'positive' },
  { icon: 'arrow-up', tone: 'negative' },
  { icon: 'goals', tone: 'positive' },
] as const;

/**
 * The cards the owner pinned on the summary, in the saved order. The page renders the server's
 * figures: indicators come from the monthly projection, goals from their own evaluation, and each
 * card fails alone.
 */
export function DashboardMetrics() {
  const { t } = useTranslation();
  const preferences = useInterfacePreferences();
  const { owner, pins, write } = useDashboardPins();

  if (preferences.isPending) {
    return (
      <>
        <SkeletonStatus>{t('dashboard.pins.loading')}</SkeletonStatus>
        {LOADING_CARDS.map((card, index) => (
          <MetricCard
            description={null}
            icon={card.icon}
            id={`pinned-card-loading-${index}`}
            key={card.icon}
            title={null}
            tone={card.tone}
            value={{ kind: 'loading' }}
          />
        ))}
      </>
    );
  }
  if (pins === undefined) {
    return <PinnedCardsError onRetry={() => void preferences.refetch()} />;
  }
  if (pins.length === 0) return <EmptyPinnedCards />;

  return (
    <>
      {pins.map((pin) =>
        pin.kind === 'KPI' ? (
          <IndicatorMetricCard key={`KPI:${pin.key}`} kpi={pin.key} />
        ) : (
          <GoalMetricCard
            goalId={pin.goalId}
            key={`GOAL:${pin.goalId}`}
            onRemove={owner ? () => write(withoutPin(pins, pin)) : null}
          />
        ),
      )}
    </>
  );
}
