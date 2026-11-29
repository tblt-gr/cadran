import type { MonthlyRecapAccount, MonthlyRecapGroup } from '@cadran/api-client';
import { useState } from 'react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { GroupingModeToggle } from '@/features/account-groups/grouping-mode/GroupingModeToggle';
import { useGroupingMode } from '@/features/account-groups/grouping-mode/useGroupingMode';
import styles from './AccountRecap.module.css';
import { AccountBalanceHeading } from './AccountBalanceHeading';
import { AccountRow } from './AccountRow';
import { RecapPendingRows } from './RecapPendingRows';
import { RecapSectionRows } from './RecapSectionRows';
import { recapSections } from './recapSections';

/** Every value is `null` while the recap loads: the chrome is real, the rows pending. */
interface AccountRecapProps {
  accounts: MonthlyRecapAccount[] | null;
  currentAsOf: string | null;
  groups: MonthlyRecapGroup[] | null;
  previousAsOf: string | null;
}

/** Oldest valuation age among the stale balances, shown once beside the title. */
function oldestStaleAge(accounts: MonthlyRecapAccount[]): number | null {
  const ages = accounts
    .flatMap((account) => [account.previousValue, account.currentValue])
    .flatMap((value) =>
      value?.quality === 'STALE' && value.ageDays !== null ? [value.ageDays] : [],
    );
  return ages.length === 0 ? null : Math.max(...ages);
}

/**
 * One row per included account, grouped by sub-group (direct totals) or by root group (roll-ups).
 * Each section carries a single subtotal row equal to the accounts it heads. An account with no
 * primary group is listed under its own section with no subtotal.
 */
export function AccountRecap({ accounts, currentAsOf, groups, previousAsOf }: AccountRecapProps) {
  const { t } = useTranslation();
  const pending = accounts === null || groups === null;
  const staleAge = oldestStaleAge(accounts ?? []);
  const staleLabel =
    staleAge === null ? undefined : t('budget.monthly.recap.accounts.stale', { days: staleAge });
  const [mode, setMode] = useGroupingMode('cadran.budget.recap.grouping', 'PRIMARY');
  const { sections, ungrouped } = recapSections(groups ?? [], accounts ?? [], mode);
  // Folded groups by id: every group starts open, or folded on a phone; one control opens or folds them all.
  const phone = useMediaQuery('(max-width: 47.999rem)');
  const [folded, setFolded] = useState<ReadonlySet<string>>(
    () => new Set(phone ? sections.map((section) => section.groupId) : []),
  );
  // Pending rows follow the loaded default: folded on a phone.
  const allOpen = pending ? !phone : sections.every((section) => !folded.has(section.groupId));
  const toggleSection = (groupId: string) =>
    setFolded((current) => {
      const next = new Set(current);
      if (!next.delete(groupId)) next.add(groupId);
      return next;
    });
  const toggleAll = () =>
    setFolded(allOpen ? new Set(sections.map((section) => section.groupId)) : new Set());
  const toggleAllLabel = t(
    allOpen
      ? 'budget.monthly.recap.accounts.collapseAll'
      : 'budget.monthly.recap.accounts.expandAll',
  );

  return (
    <section
      aria-labelledby="monthly-recap-accounts-title"
      className={`card data-panel ${styles.panel}`}
    >
      <div className={styles.heading}>
        <div className={styles.titleGroup}>
          <h3 id="monthly-recap-accounts-title">{t('budget.monthly.recap.accounts.title')}</h3>
          {staleAge === null ? null : (
            <span aria-label={staleLabel} className={styles.stale} role="img" title={staleLabel}>
              <Icon name="clock" size={14} />
            </span>
          )}
        </div>
        <div className={styles.headingActions}>
          {pending || sections.length > 0 ? (
            <button
              aria-label={toggleAllLabel}
              className="icon-ghost"
              disabled={pending}
              onClick={toggleAll}
              title={toggleAllLabel}
              type="button"
            >
              <Icon name={allOpen ? 'chevrons-up' : 'chevrons-down'} size={16} />
            </button>
          ) : null}
          <GroupingModeToggle disabled={pending} mode={mode} onChange={setMode} />
        </div>
      </div>
      {accounts?.length === 0 ? (
        <p className={styles.empty}>{t('budget.monthly.recap.accounts.empty')}</p>
      ) : (
        <div className={styles.tableScroll}>
          <table>
            <caption className="sr-only">{t('budget.monthly.recap.accounts.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('budget.monthly.recap.accounts.account')}</th>
                <th scope="col">
                  <AccountBalanceHeading date={previousAsOf} />
                </th>
                <th scope="col">
                  <AccountBalanceHeading date={currentAsOf} />
                </th>
                <th className={styles.share} scope="col">
                  {t('budget.monthly.recap.accounts.share')}
                </th>
              </tr>
            </thead>
            {pending ? <RecapPendingRows folded={phone} /> : null}
            {sections.map((section) => (
              <RecapSectionRows
                expanded={!folded.has(section.groupId)}
                key={section.groupId}
                onToggle={() => toggleSection(section.groupId)}
                section={section}
              />
            ))}
            {ungrouped.length > 0 ? (
              <tbody>
                <tr className={styles.groupRow}>
                  <th colSpan={4} scope="rowgroup">
                    {t('budget.monthly.recap.accounts.ungrouped')}
                  </th>
                </tr>
                {ungrouped.map((account) => (
                  <AccountRow key={account.accountId} member={{ account, subGroup: null }} />
                ))}
              </tbody>
            ) : null}
          </table>
        </div>
      )}
    </section>
  );
}
