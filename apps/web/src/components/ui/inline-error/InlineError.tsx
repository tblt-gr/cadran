import { useTranslation } from 'react-i18next';
import styles from './InlineError.module.css';

interface InlineErrorProps {
  message: string;
  /** Leave it out when retrying cannot help, such as a refused save. */
  onRetry?: () => void;
}

/** A failed read or write inside a panel: the panel keeps its place and says what went wrong. */
export function InlineError({ message, onRetry }: InlineErrorProps) {
  const { t } = useTranslation();

  return (
    <div className={styles.error} role="alert">
      <p>{message}</p>
      {onRetry ? (
        <button className="secondary-action" onClick={onRetry} type="button">
          {t('actions.retry')}
        </button>
      ) : null}
    </div>
  );
}
