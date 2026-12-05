import type {
  Account,
  CreateTransactionRequest,
  TransactionLabelSuggestion,
} from '@cadran/api-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/form-layout/FormField';
import { formatAmount } from '@/lib/decimal';
import type { AmountDirection } from '@/lib/signedAmount';
import type {
  TransactionFormErrors,
  TransactionFormValues,
} from '@/features/transactions/transaction-form/transactionFormValues';
import { TransactionAmountField } from './amount-field/TransactionAmountField';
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
  /** The previous entry the draft was filled from, while its label is untouched. */
  appliedSuggestion: TransactionLabelSuggestion | null;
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
  onApplySuggestion: (suggestion: TransactionLabelSuggestion) => void;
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
  appliedSuggestion,
  balanceAfter,
  direction,
  editing,
  errors,
  insufficient,
  loadingRow = false,
  onAccountChosen,
  onApplySuggestion,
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
        suggestions={
          editing
            ? null
            : {
                accounts,
                appliedOn: appliedSuggestion?.lastBookedOn ?? null,
                onApply: onApplySuggestion,
              }
        }
        showErrors={showErrors}
        values={values}
      />

      <TransactionAmountField
        assetCode={amountAssetCode}
        direction={direction}
        insufficient={insufficient}
        invalid={showErrors && Boolean(errors.amountValue)}
        onChange={(value) => set('amountValue', value)}
        value={values.amountValue}
        variation={appliedSuggestion?.amountVariation ?? null}
      />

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
