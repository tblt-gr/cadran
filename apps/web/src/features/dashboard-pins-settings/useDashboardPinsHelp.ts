import { useTranslation } from 'react-i18next';
import { MAX_DASHBOARD_PINS } from '@/features/pins/dashboardPins';

/** The line under the section title: what the summary cards are and how many fit. */
export function useDashboardPinsHelp(): string {
  const { t } = useTranslation();
  return t('dashboard.pins.settings.help', { max: MAX_DASHBOARD_PINS });
}
