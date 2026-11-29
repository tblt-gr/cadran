import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './QueryState.module.css';

interface QueryStateProps {
  kind: 'error' | 'unauthorized' | 'empty';
  title: string;
  /** One paragraph per entry. */
  description?: string | readonly string[];
  /** Shows the retry button of an `error`; leave it out when retrying cannot help. */
  onRetry?: () => void;
  /** The way out of an `empty` panel, or of an error that retrying cannot fix. */
  action?: ReactNode;
  headingLevel?: 2 | 3;
}

/**
 * What a panel shows instead of its data: the read failed, is not allowed, or found nothing.
 * Loading is the skeleton's job.
 */
export function QueryState({
  kind,
  title,
  description,
  onRetry,
  action,
  headingLevel = 2,
}: QueryStateProps) {
  const { t } = useTranslation();
  const Heading = headingLevel === 3 ? 'h3' : 'h2';

  return (
    <section className={`card ${styles.state}`} role={kind === 'empty' ? undefined : 'alert'}>
      <Heading>{title}</Heading>
      {[description ?? []].flat().map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {kind === 'error' && onRetry ? (
        <button className="secondary-action" onClick={onRetry} type="button">
          {t('actions.retry')}
        </button>
      ) : null}
      {action}
    </section>
  );
}
