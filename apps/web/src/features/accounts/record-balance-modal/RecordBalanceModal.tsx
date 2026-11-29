import type { Account, AccountBalanceSnapshot } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { accountErrorDay, accountErrorKind } from '@/features/accounts/accountError';
import { RecordBalanceForm } from '@/features/accounts/record-balance-form/RecordBalanceForm';
import { useRecordAccountBalance } from '@/features/accounts/useRecordAccountBalance';

/** The existing record form in its modal, started blank or in correction mode on one snapshot. */
export function RecordBalanceModal({
  account,
  correcting,
  initialAsOf,
  close,
  onRecorded = close,
}: {
  account: Account;
  correcting?: AccountBalanceSnapshot;
  /** Day the form opens on, for a balance asked for a given month end. */
  initialAsOf?: string;
  close: () => void;
  /** Called once a balance has been recorded or corrected. */
  onRecorded?: () => void;
}) {
  const { t } = useTranslation();
  const record = useRecordAccountBalance(onRecorded);

  return (
    <Modal
      intent={correcting ? 'edit' : 'create'}
      close={close}
      title={t('accounts.balances.title', { label: account.label })}
    >
      <RecordBalanceForm
        account={account}
        initialAsOf={initialAsOf}
        initialEditing={correcting}
        onCancel={close}
        onCorrected={onRecorded}
        onSubmit={(body) => record.mutate({ accountId: account.id, body })}
        pending={record.isPending}
        submitError={accountErrorKind(record.error, record.isError)}
        submitErrorDay={accountErrorDay(record.error)}
        valuation={account.valuation}
      />
    </Modal>
  );
}
