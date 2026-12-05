import { useTranslation } from 'react-i18next';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import styles from './EmptyPinnedCards.module.css';

const SETTINGS_PATH = '/parameters/interface';

/** No card is pinned: the summary shows none and says where to choose them. */
export function EmptyPinnedCards() {
  const { t } = useTranslation();
  return (
    <p className={styles.hint}>
      {t('dashboard.pins.empty')}{' '}
      <a href={SETTINGS_PATH} onClick={(event) => handleClientNavigation(event, SETTINGS_PATH)}>
        {t('dashboard.pins.emptyLink')}
      </a>
    </p>
  );
}
