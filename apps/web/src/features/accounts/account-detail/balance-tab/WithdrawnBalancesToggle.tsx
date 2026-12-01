import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { useBalanceSnapshots } from '@/features/accounts/record-balance-form/balance-snapshots/useBalanceSnapshots';

interface Props {
  accountId: string;
  pressed: boolean;
  onToggle: () => void;
}

/** Eye button of the Solde tab header: inert until a loaded balance is a withdrawn one. */
export function WithdrawnBalancesToggle({ accountId, pressed, onToggle }: Props) {
  const snapshots = useBalanceSnapshots(accountId);
  const withdrawn = snapshots.data?.items.some((snapshot) => !snapshot.active) ?? false;

  return <WithdrawnBalancesButton disabled={!withdrawn} onToggle={onToggle} pressed={pressed} />;
}

/** The button alone, which the page skeleton draws disabled. */
export function WithdrawnBalancesButton({
  disabled,
  pressed,
  onToggle,
}: {
  disabled: boolean;
  pressed: boolean;
  onToggle?: () => void;
}) {
  const { t } = useTranslation();
  const label = t('accounts.balanceTab.showWithdrawn');

  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className="icon-button"
      disabled={disabled}
      onClick={onToggle}
      title={label}
      type="button"
    >
      <Icon name={pressed ? 'eye' : 'eye-off'} size={18} />
    </button>
  );
}
