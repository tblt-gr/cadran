import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import type {
  Account,
  CreateTransactionRequest,
  Transaction,
  UpdateTransactionRequest,
} from '@cadran/api-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { TransactionSubmitError } from '@/features/transactions/submit-error/TransactionSubmitError';
import type { TransactionErrorKind } from '@/features/transactions/transactionError';
import {
  initialRefundEditValues,
  transactionRequest,
  validateTransactionValues,
} from '@/features/transactions/transaction-form/transactionFormValues';
import { formatAmount } from '@/lib/decimal';
import styles from './RefundEditForm.module.css';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

interface Props {
  accounts: Account[];
  transaction: Transaction;
  onSubmit: (body: CreateTransactionRequest | UpdateTransactionRequest) => void;
  pending: boolean;
  submitError: TransactionErrorKind | null;
  submitErrorDay?: string | null;
  submitErrorDetail?: string | null;
}

export function RefundEditForm({
  accounts,
  transaction,
  onSubmit,
  pending,
  submitError,
  submitErrorDay,
  submitErrorDetail,
}: Props) {
  const { t, i18n } = useTranslation();
  const fixedHintId = useId();
  const today = useWorkspaceToday();
  const [values, setValues] = useState(() => initialRefundEditValues(transaction, accounts, today));
  const [showErrors, setShowErrors] = useState(false);
  // Allocation is echoed from the saved transaction, never rebuilt from category defaults.
  const errors = validateTransactionValues(
    { ...values, splitMode: false, categoryId: '' },
    accounts,
    today,
    transaction,
  );
  const eligible = accounts.filter(
    (account) =>
      account.id === transaction.accountId ||
      (account.status === 'ACTIVE' &&
        account.valuationMode !== 'PORTFOLIO' &&
        account.assetCode === transaction.amount.assetCode),
  );
  return (
    <ModalForm
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (Object.keys(errors).length) {
          setShowErrors(true);
          return;
        }
        onSubmit({
          ...transactionRequest(values, accounts, transaction),
          nature: 'REFUND',
          version: transaction.version,
          userLabel: transaction.userLabel,
          amount: transaction.amount,
          categoryId: null,
          splits: transaction.splits.map((split) => ({
            categoryId: split.categoryId,
            amount: split.amount,
            analyticAxes: split.analyticAxes,
            note: split.note,
          })),
        });
      }}
    >
      {submitError ? (
        <TransactionSubmitError
          className={styles.alert}
          accountId={values.accountId}
          kind={submitError}
          day={submitErrorDay}
          detail={submitErrorDetail}
        />
      ) : null}
      <p>{t('transactions.list.refundOf', { label: transaction.refundOriginalLabel })}</p>
      <FormGrid>
        <label>
          <span>{t('transactions.fields.account')}</span>
          <select
            aria-invalid={showErrors && errors.accountId ? true : undefined}
            value={values.accountId}
            onChange={(event) => {
              const accountId = event.target.value;
              setValues((current) => ({ ...current, accountId }));
            }}
          >
            {eligible.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
          </select>
        </label>
        {(['bookedOn', 'rawLabel', 'counterparty', 'note'] as const).map((field) => (
          <label key={field}>
            <span>{t(`transactions.fields.${field === 'rawLabel' ? 'label' : field}`)}</span>
            <input
              type={field === 'bookedOn' ? 'date' : 'text'}
              value={values[field]}
              aria-invalid={showErrors && errors[field] ? true : undefined}
              onChange={(event) => {
                const value = event.target.value;
                setValues((current) => ({ ...current, [field]: value }));
              }}
            />
            {showErrors && errors[field] ? (
              <small role="alert">{t(`transactions.validation.${field}`)}</small>
            ) : null}
          </label>
        ))}
        <label>
          <span>{t('transactions.fields.amount')}</span>
          <input
            disabled
            value={formatAmount(
              transaction.amount.value,
              transaction.amount.assetCode,
              i18n.language,
            )}
            aria-describedby={fixedHintId}
          />
        </label>
      </FormGrid>
      <p id={fixedHintId}>{t('transactions.form.refundFixed')}</p>
      <FormGrid>
        {transaction.splits.map((split) => (
          <label key={split.id}>
            <span>{split.categoryLabel}</span>
            <input
              disabled
              value={formatAmount(split.amount.value, split.amount.assetCode, i18n.language)}
              aria-describedby={fixedHintId}
            />
          </label>
        ))}
      </FormGrid>
      <ModalActions>
        <button className="primary-action" disabled={pending} type="submit">
          {t(pending ? 'transactions.form.saving' : 'transactions.form.save')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}
