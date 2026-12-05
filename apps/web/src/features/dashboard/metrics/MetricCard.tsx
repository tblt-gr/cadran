import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon/Icon';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import styles from './MetricCard.module.css';

type MetricTone = 'negative' | 'neutral' | 'positive' | 'warning';
type MetricValue =
  { kind: 'loading' } | { kind: 'money'; text: ReactNode } | { kind: 'unavailable'; text: string };

interface MetricCardProps {
  /** `null` while the period is not known yet (page chunk still loading). */
  description: string | null;
  icon: IconName;
  id: string;
  /** `null` while the title itself is pending, as for a goal that is still loading. */
  title: string | null;
  tone: MetricTone;
  value: MetricValue;
  /** A status or an action under the figure: a goal's status badge, a retry, a removal. */
  footer?: ReactNode;
}

export function MetricCard({ description, footer, icon, id, title, tone, value }: MetricCardProps) {
  return (
    <section className={`card ${styles.card}`} aria-labelledby={id}>
      <h2 className={styles.label} id={id}>
        <span className={`${styles.mark} ${styles[tone]}`}>
          <Icon name={icon} size={16} />
        </span>
        {title ?? <SkeletonBlock className={styles.titleSkeleton} />}
      </h2>
      <p
        className={value.kind === 'unavailable' ? styles.unavailable : `money ${styles.value}`}
        data-visual-mask
      >
        {value.kind === 'loading' ? (
          <SkeletonBlock className={styles.valueSkeleton} data-testid="metric-skeleton" />
        ) : (
          value.text
        )}
      </p>
      <p className={styles.description} data-visual-mask>
        {description ?? <SkeletonBlock className={styles.descriptionSkeleton} />}
      </p>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </section>
  );
}
