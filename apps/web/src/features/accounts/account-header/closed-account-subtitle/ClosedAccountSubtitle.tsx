import { useTranslation } from 'react-i18next';
import { ExplainInfo } from '@/features/investments/explain-info/ExplainInfo';
import { formatCalendarNumericDay } from '@/lib/decimal';
import styles from './ClosedAccountSubtitle.module.css';

/** When the account closed, with an "i" that says what stays possible and how to reopen it. */
export function ClosedAccountSubtitle({ closedOn }: { closedOn: string }) {
  const { t } = useTranslation();

  return (
    <span className={styles.subtitle}>
      {t('accounts.detail.closed.subtitle', { date: formatCalendarNumericDay(closedOn) })}
      <ExplainInfo
        buttonLabel={t('accounts.detail.closed.explain')}
        text={t('accounts.detail.closed.text')}
        title={t('accounts.detail.closed.title')}
      />
    </span>
  );
}
