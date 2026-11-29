import type {
  Account,
  CreateTransactionRequest,
  Transaction,
  UpdateTransactionRequest,
} from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { RefundEditForm } from '@/features/transactions/refund-edit-form/RefundEditForm';
import { Modal } from '@/components/ui/modal/Modal';
import type { TransactionErrorKind } from '@/features/transactions/transactionError';
import {
  TransactionForm,
  type TransactionFormDefaults,
} from '@/features/transactions/transaction-form/TransactionForm';

interface TransactionEditorProps {
  accounts: Account[];
  close: () => void;
  defaults?: TransactionFormDefaults;
  defaultAccountId?: string;
  onSubmit: (body: CreateTransactionRequest | UpdateTransactionRequest) => void;
  pending: boolean;
  submitError: TransactionErrorKind | null;
  submitErrorDay?: string | null;
  submitErrorDetail?: string | null;
  transaction?: Transaction;
}

export function TransactionEditor({
  accounts,
  close,
  defaults,
  defaultAccountId,
  onSubmit,
  pending,
  submitError,
  submitErrorDay,
  submitErrorDetail,
  transaction,
}: TransactionEditorProps) {
  const { t } = useTranslation();
  const creating = transaction === undefined;

  const common = {
    accounts,
    onSubmit,
    pending,
    submitError,
    submitErrorDay,
    submitErrorDetail,
  };

  return (
    <Modal
      close={close}
      intent={creating ? 'create' : 'edit'}
      title={t(creating ? 'transactions.form.createTitle' : 'transactions.form.editTitle')}
    >
      {transaction?.nature === 'REFUND' ? (
        <RefundEditForm {...common} key={transaction.id} transaction={transaction} />
      ) : (
        <TransactionForm
          {...common}
          defaults={defaults}
          defaultAccountId={defaultAccountId}
          key={creating ? 'create' : transaction.id}
          transaction={transaction}
        />
      )}
    </Modal>
  );
}
