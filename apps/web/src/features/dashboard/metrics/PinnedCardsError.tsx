import { useTranslation } from 'react-i18next';
import styles from './MetricCard.module.css';

/** The pinned cards could not be read: one card says so, with its retry. */
export function PinnedCardsError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="pinned-cards-error-title" className={`card ${styles.card}`}>
      <h2 className={styles.label} id="pinned-cards-error-title">
        {t('dashboard.pins.error.title')}
      </h2>
      <p className={styles.unavailable} role="alert">
        {t('dashboard.pins.error.description')}
      </p>
      <div className={styles.footer}>
        <button className="secondary-action" onClick={onRetry} type="button">
          {t('actions.retry')}
        </button>
      </div>
    </section>
  );
}
