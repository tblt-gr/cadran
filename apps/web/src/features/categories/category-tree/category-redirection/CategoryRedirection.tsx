import type { CategoryReplacement } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import styles from './CategoryRedirection.module.css';
import { formatCalendarDay } from '@/lib/decimal';

interface CategoryRedirectionProps {
  replacement: CategoryReplacement | null;
}

/**
 * Where a category sends its classifications. A merge redirects the whole
 * history and a replacement only from a date, so the two never read alike, and
 * neither is carried by colour alone.
 */
export function CategoryRedirection({ replacement }: CategoryRedirectionProps) {
  const { t, i18n } = useTranslation();

  if (replacement === null) {
    return <span className={styles.none}>{t('categories.list.noRedirection')}</span>;
  }

  const target = replacement.targetLabel ?? t('categories.list.unavailableTarget');

  return (
    <span className={styles.redirection}>
      {replacement.kind === 'MERGE'
        ? t('categories.list.mergedInto', { target })
        : replacement.effectiveFrom
          ? t('categories.list.replacedFrom', {
              date: formatCalendarDay(replacement.effectiveFrom, i18n.language),
              target,
            })
          : t('categories.list.replacedBy', { target })}
    </span>
  );
}
