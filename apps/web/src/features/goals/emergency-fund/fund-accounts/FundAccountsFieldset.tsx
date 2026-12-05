import type { Account } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { orderGroupsDepthFirst } from '@/features/account-groups/groupPaths';
import type { FundAccounts } from './useFundAccounts';
import styles from './FundAccountsFieldset.module.css';

interface Props {
  /** `null` while the accounts load: the legend stays real, the rows are pending. */
  data: FundAccounts | null;
  selected: string[];
  onChange: (accountIds: string[]) => void;
}

function sections({ accounts, groups }: FundAccounts, noGroup: string) {
  if (groups.length === 0) return [{ id: 'all', title: null, rows: accounts }];
  const grouped = orderGroupsDepthFirst(groups).map(({ group, path }) => ({
    id: group.id,
    title: path,
    rows: accounts.filter((account) => account.primaryGroupId === group.id),
  }));
  const known = new Set(groups.map((group) => group.id));
  const rest = accounts.filter(
    (account) => account.primaryGroupId === null || !known.has(account.primaryGroupId),
  );

  return [...grouped, { id: 'none', title: noGroup, rows: rest }].filter(
    (section) => section.rows.length > 0,
  );
}

/** Which accounts back the fund; an account left out of net worth cannot. */
export function FundAccountsFieldset({ data, selected, onChange }: Props) {
  const { t } = useTranslation();
  const toggle = (id: string, checked: boolean) =>
    onChange(checked ? [...selected, id] : selected.filter((other) => other !== id));
  const row = (account: Account) => (
    <li key={account.id}>
      <label>
        <input
          aria-describedby={account.includeInNetWorth ? undefined : 'fund-accounts-excluded'}
          checked={selected.includes(account.id)}
          disabled={!account.includeInNetWorth}
          onChange={(event) => toggle(account.id, event.target.checked)}
          type="checkbox"
        />
        <span>{account.label}</span>
        <small>{t(`accounts.liquidityLevels.${account.liquidityLevel}`)}</small>
      </label>
    </li>
  );

  return (
    <fieldset className={styles.accounts}>
      <legend>{t('goals.emergencyFund.accounts')}</legend>
      {data === null ? (
        <ul>
          <li>
            <SkeletonBlock />
          </li>
          <li>
            <SkeletonBlock />
          </li>
        </ul>
      ) : data.accounts.length === 0 ? (
        <p>{t('goals.emergencyFund.noAccount')}</p>
      ) : (
        sections(data, t('accounts.form.noGroup')).map((section) =>
          section.title === null ? (
            <ul key={section.id}>{section.rows.map(row)}</ul>
          ) : (
            <div key={section.id} role="group" aria-label={section.title}>
              <p aria-hidden="true">{section.title}</p>
              <ul>{section.rows.map(row)}</ul>
            </div>
          ),
        )
      )}
      {data?.accounts.some((account) => !account.includeInNetWorth) ? (
        <small id="fund-accounts-excluded">{t('accounts.form.emergencyFundHint')}</small>
      ) : null}
    </fieldset>
  );
}
