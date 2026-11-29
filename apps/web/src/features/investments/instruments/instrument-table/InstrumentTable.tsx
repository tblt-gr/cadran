import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { InstrumentLink } from '@/features/investments/instrument-link/InstrumentLink';
import type { Instrument } from '@cadran/api-client';
import { ActionMenu } from '@/components/ui/action-menu/ActionMenu';
import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { StatusBadge } from '@/components/ui/status-badge/StatusBadge';
import styles from './InstrumentTable.module.css';

/** `items: null` is the pending state: real caption and headings, blocks in the cells. */
type Props =
  | { items: null }
  | {
      items: readonly Instrument[];
      onEdit: (item: Instrument) => void;
      onStatus: (item: Instrument) => void;
    };

const instrumentTableHeadings = ['name', 'type', 'region', 'status', ''] as const;
const PENDING_ROWS = 8;

export function InstrumentTable(props: Props) {
  const { t } = useTranslation();
  const T = 'investments.instruments';
  const pending = props.items === null;
  return (
    <div
      aria-busy={pending || undefined}
      className={`card data-panel ${styles.panel}`}
      data-testid={pending ? 'instruments-skeleton' : undefined}
    >
      {pending ? <SkeletonStatus>{t('portfolio.instruments.loading')}</SkeletonStatus> : null}
      <div className="data-scroll">
        <table>
          <caption className="sr-only">{t('investments.tabs.instruments')}</caption>
          <thead>
            <tr>
              {instrumentTableHeadings.map((key, index) => (
                <th
                  className={index >= 1 && index <= 3 ? styles.detail : undefined}
                  key={key}
                  scope="col"
                >
                  {key ? t(`${T}.table.${key}` as ParseKeys) : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody aria-hidden={pending || undefined}>
            {props.items === null
              ? Array.from({ length: PENDING_ROWS }, (_, row) => (
                  <tr key={row}>
                    <th scope="row">
                      <SkeletonBlock className={styles.block} />
                      <small>
                        <SkeletonBlock className={styles.block} />
                      </small>
                    </th>
                    <td className={styles.detail}>
                      <SkeletonBlock className={styles.block} />
                      <small className={styles.sub}>
                        <SkeletonBlock className={styles.block} />
                      </small>
                    </td>
                    <td className={styles.detail}>
                      <SkeletonBlock className={styles.block} />
                      <small className={styles.sub}>
                        <SkeletonBlock className={styles.block} />
                      </small>
                    </td>
                    <td className={styles.detail}>
                      <SkeletonBlock className={styles.block} />
                    </td>
                    <td>
                      <SkeletonBlock className={styles.actionBlock} />
                    </td>
                  </tr>
                ))
              : props.items.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <InstrumentLink instrument={item} />
                      <small>
                        {[item.isin, item.ticker].filter(Boolean).join(' · ') ||
                          t(`${T}.table.noIdentifier`)}
                      </small>
                    </th>
                    <td className={styles.detail}>
                      {t(`${T}.typesShort.${item.instrumentType}`, { defaultValue: '' })}
                      <small className={styles.sub}>
                        {item.assetClass
                          ? t(`${T}.classes.${item.assetClass}`)
                          : t(`${T}.table.classUnset`)}
                      </small>
                    </td>
                    <td className={styles.detail}>
                      {item.region ? t(`${T}.regions.${item.region}`) : t(`${T}.table.unset`)}
                      <small className={styles.sub}>{item.currencyCode}</small>
                    </td>
                    <td className={styles.detail}>
                      <StatusBadge tone={item.status === 'ACTIVE' ? 'positive' : 'info'}>
                        {item.status === 'ACTIVE'
                          ? t(`${T}.status.ACTIVE`)
                          : t(`${T}.status.INACTIVE`)}
                      </StatusBadge>
                    </td>
                    <td>
                      <ActionMenu
                        label={t(`${T}.table.actionsFor`, { name: item.name })}
                        items={[
                          {
                            id: 'edit',
                            icon: 'edit',
                            label: t(`${T}.table.editNamed`, { name: item.name }),
                            text: t(`${T}.actions.edit`),
                            onSelect: () => props.onEdit(item),
                          },
                          {
                            id: 'status',
                            icon: 'archive',
                            label:
                              item.status === 'ACTIVE'
                                ? t(`${T}.table.archiveNamed`, { name: item.name })
                                : t(`${T}.table.reactivateNamed`, { name: item.name }),
                            text:
                              item.status === 'ACTIVE'
                                ? t(`${T}.actions.archive`)
                                : t(`${T}.actions.reactivate`),
                            onSelect: () => props.onStatus(item),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
