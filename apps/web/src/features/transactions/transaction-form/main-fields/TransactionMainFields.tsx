import type { Account, CreateTransactionRequest } from '@cadran/api-client';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/form-layout/FormField';
import {
  hasRecordedAmount,
  SignedAmountHint,
} from '@/components/ui/signed-amount-hint/SignedAmountHint';
import { formatAmount } from '@/lib/decimal';
import { InsufficientBalanceMessage } from '@/features/transactions/insufficient-balance/InsufficientBalanceMessage';
import type { AmountDirection } from '@/lib/signedAmount';
import type {
  TransactionFormErrors,
  TransactionFormValues,
} from '@/features/transactions/transaction-form/transactionFormValues';
import { TransactionLabelFields } from './label-fields/TransactionLabelFields';
import styles from './TransactionMainFields.module.css';

const NATURES: TransactionFormValues['nature'][] = ['EXPENSE', 'INCOME', 'FEE', 'ADJUSTMENT'];
const PAYMENT_METHODS: Array<NonNullable<CreateTransactionRequest['paymentMethod']>> = [
  'CARD',
  'TRANSFER',
  'DIRECT_DEBIT',
  'CHECK',
  'CASH',
  'OTHER',
];

interface TransactionMainFieldsProps {
  accounts: Account[];
  amountAssetCode: string;
  /** The exact balance after this entry, or `null` when it cannot be calculated. */
  balanceAfter: { value: string; assetCode: string } | null;
  direction: AmountDirection | null;
  editing: boolean;
  errors: TransactionFormErrors;
  /** The edited row is still loading: no choice may read as its value. */
  loadingRow?: boolean;
  /**
   * The amount would put the account below zero: `refused` once the server said so (the input then
   * takes focus), otherwise a client hint. `day` is the first negative day when known.
   */
  insufficient: { day: string | null; refused: boolean } | null;
  onAccountChosen: () => void;
  onChange: <K extends keyof TransactionFormValues>(
    field: K,
    value: TransactionFormValues[K],
  ) => void;
  rawLabelLocked: boolean;
  showErrors: boolean;
  /** The date is later this month, so the row can only be pending. */
  upcoming: boolean;
  /** Id of the planned-date hint, which the state field also points at. */
  upcomingHintId: string;
  /** The values with the default account and the planned state applied. */
  resolvedAccountId: string;
  values: TransactionFormValues;
}

/** The account, date, label, amount, nature and payment method fields, folded in the form grid. */
export function TransactionMainFields({
  accounts,
  amountAssetCode,
  balanceAfter,
  direction,
  editing,
  errors,
  insufficient,
  loadingRow = false,
  onAccountChosen,
  onChange: set,
  rawLabelLocked,
  resolvedAccountId,
  showErrors,
  upcoming,
  upcomingHintId,
  values,
}: TransactionMainFieldsProps) {
  const { t, i18n } = useTranslation();
  const errorId = useId();
  const amountInput = useRef<HTMLInputElement>(null);
  const refused = insufficient?.refused === true;

  useEffect(() => {
    if (refused) amountInput.current?.focus();
  }, [refused]);

  // The exact balance the server reports for an account, when it can be calculated.
  const accountOptionLabel = (account: Account) => {
    const balance = account.valuation?.amount ?? null;

    return balance === null
      ? account.label
      : `${account.label} · ${formatAmount(balance.value, balance.assetCode, i18n.language)}`;
  };

  return (
    <>
      <FormField
        error={showErrors && errors.accountId ? t('transactions.validation.account') : undefined}
        hint={
          balanceAfter || editing ? (
            <>
              {balanceAfter ? (
                <span className={styles.line}>
                  {t('transactions.transfer.balanceAfter', {
                    amount: formatAmount(balanceAfter.value, balanceAfter.assetCode, i18n.language),
                  })}
                </span>
              ) : null}
              {editing ? (
                <span className={styles.line}>{t('transactions.form.accountLocked')}</span>
              ) : null}
            </>
          ) : undefined
        }
        label={t('transactions.fields.account')}
      >
        {({ fieldId, describedBy }) => (
          <select
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.accountId ? true : undefined}
            disabled={editing}
            id={fieldId}
            onChange={(event) => {
              onAccountChosen();
              set('accountId', event.target.value);
            }}
            value={resolvedAccountId}
          >
            {!editing ? (
              <option value="">{t('transactions.transfer.fields.selectAccount')}</option>
            ) : null}
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {accountOptionLabel(account)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        error={showErrors && errors.bookedOn ? t('transactions.validation.bookedOn') : undefined}
        hint={
          upcoming ? (
            <span id={upcomingHintId}>{t('transactions.form.upcomingHint')}</span>
          ) : undefined
        }
        label={t('transactions.fields.bookedOn')}
      >
        {({ fieldId, describedBy }) => (
          <input
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.bookedOn ? true : undefined}
            id={fieldId}
            onChange={(event) => set('bookedOn', event.target.value)}
            type="date"
            value={values.bookedOn}
          />
        )}
      </FormField>

      <TransactionLabelFields
        errorId={errorId}
        errors={errors}
        locked={rawLabelLocked}
        onChange={set}
        showErrors={showErrors}
        values={values}
      />

      <FormField
        error={
          (showErrors && errors.amountValue) || insufficient ? (
            <>
              {showErrors && errors.amountValue ? (
                <span className={styles.line}>{t('transactions.validation.amount')}</span>
              ) : null}
              {insufficient ? (
                <span className={styles.line}>
                  <InsufficientBalanceMessage date={insufficient.day} />
                </span>
              ) : null}
            </>
          ) : undefined
        }
        label={t('transactions.fields.amount')}
      >
        {({ fieldId, describedBy }) => (
          <>
            <input
              aria-describedby={
                [
                  hasRecordedAmount(values.amountValue) ? `${errorId}-amountHint` : null,
                  describedBy,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              aria-invalid={(showErrors && errors.amountValue) || insufficient ? true : undefined}
              autoComplete="off"
              id={fieldId}
              inputMode="decimal"
              onChange={(event) => set('amountValue', event.target.value)}
              ref={amountInput}
              spellCheck={false}
              value={values.amountValue}
            />
            {/* Stays beside an overdraft warning: the figure is what caused it. */}
            <SignedAmountHint
              assetCode={amountAssetCode}
              direction={direction}
              id={`${errorId}-amountHint`}
              recordedOnly
              typed={values.amountValue}
            />
          </>
        )}
      </FormField>

      <FormField
        error={showErrors && errors.nature ? t('transactions.validation.nature') : undefined}
        label={t('transactions.fields.nature')}
      >
        {({ fieldId, describedBy }) => (
          <select
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.nature ? true : undefined}
            id={fieldId}
            onChange={(event) =>
              set('nature', event.target.value as TransactionFormValues['nature'])
            }
            value={loadingRow ? '' : values.nature}
          >
            {loadingRow ? <option value="" /> : null}
            {NATURES.map((nature) => (
              <option key={nature} value={nature}>
                {t(`transactions.natures.${nature}`)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <label>
        <span>{t('transactions.fields.paymentMethod')}</span>
        <select
          onChange={(event) =>
            set('paymentMethod', event.target.value as TransactionFormValues['paymentMethod'])
          }
          value={values.paymentMethod}
        >
          <option value="">{t('transactions.form.noPaymentMethod')}</option>
          {PAYMENT_METHODS.map((method) => (
            <option key={method} value={method}>
              {t(`transactions.paymentMethods.${method}`)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
