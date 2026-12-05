import { useTranslation } from 'react-i18next';
import styles from './AppearanceSetting.module.css';

/** A sample drawn from the applied tokens: primary action, tab, focus ring and one curve. */
export function AppearancePreview() {
  const { t } = useTranslation();

  return (
    <div
      aria-label={t('settings.interface.appearance.preview')}
      className={styles.preview}
      role="img"
    >
      <span className={styles.button}>{t('settings.interface.appearance.sample.button')}</span>
      <span className={styles.tab}>{t('settings.interface.appearance.sample.tab')}</span>
      <span className={styles.focus}>{t('settings.interface.appearance.sample.focus')}</span>
      <svg className={styles.curve} viewBox="0 0 80 24">
        <path d="M1 21 L16 15 L30 17 L46 9 L62 11 L79 3" />
      </svg>
    </div>
  );
}
