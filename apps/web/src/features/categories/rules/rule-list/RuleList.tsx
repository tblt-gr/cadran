import type { CategorizationRule } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { RuleRow } from './RuleRow';
import styles from './RuleList.module.css';

interface RuleListProps {
  busy?: boolean;
  canEdit: boolean;
  onArchive: (rule: CategorizationRule) => void;
  onEdit: (rule: CategorizationRule) => void;
  onPreview: (rule: CategorizationRule) => void;
  onToggle: (rule: CategorizationRule) => void;
  rules: CategorizationRule[];
}

export function RuleList({
  busy = false,
  canEdit,
  onArchive,
  onEdit,
  onPreview,
  onToggle,
  rules,
}: RuleListProps) {
  const { t } = useTranslation();
  return (
    <div aria-busy={busy || undefined} className={`card data-panel ${styles.panel}`}>
      <div className="data-scroll">
        <table>
          <caption className="sr-only">{t('categorizationRules.list.caption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('categorizationRules.list.priority')}</th>
              <th scope="col">{t('categorizationRules.list.label')}</th>
              <th className={styles.optional} scope="col">
                {t('categorizationRules.list.period')}
              </th>
              <th className={styles.optional} scope="col">
                {t('categorizationRules.list.scope')}
              </th>
              <th className={styles.optional} scope="col">
                {t('categorizationRules.list.applied')}
              </th>
              <th className={styles.optional} scope="col">
                {t('categorizationRules.list.status')}
              </th>
              <th scope="col">
                <span className="sr-only">{t('categorizationRules.list.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <RuleRow
                canEdit={canEdit}
                key={rule.id}
                onArchive={onArchive}
                onEdit={onEdit}
                onPreview={onPreview}
                onToggle={onToggle}
                rule={rule}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
