import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import type { Account, CreateTransferRequest } from '@cadran/api-client';
import { useId, useState } from 'react';
import { TransferAdditionalFields } from './TransferAdditionalFields';
import { TransferAccountField } from './TransferAccountField';
import { balancesAfterTransfer, transferOverdraws } from './balancesAfterTransfer';
import { useAppliedTransferSuggestion } from '@/features/transactions/label-suggestions/useAppliedTransferSuggestion';
import { TransferAmountField } from './TransferAmountField';
import { TransferLabelField } from './TransferLabelField';
import { useTranslation } from 'react-i18next';
import type { TransactionErrorKind } from '@/features/transactions/transactionError';
import {
  isCrossAssetTransfer,
  transferRequest,
  validateTransferValues,
} from './transferFormValues';
import type { TransferFormDefaults } from './initialTransferFormValues';
import { useTransferFormValues } from './useTransferFormValues';
import { TransactionSubmitError } from '@/features/transactions/submit-error/TransactionSubmitError';
import formStyles from '@/features/transactions/transaction-form/TransactionForm.module.css';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

export type { TransferFormDefaults } from './initialTransferFormValues';

interface TransferFormProps {
  accounts: Account[];
  defaults?: TransferFormDefaults;
  onSubmit: (body: CreateTransferRequest) => void;
  pending: boolean;
  submitError: TransactionErrorKind | null;
  /** For an insufficient balance: the first day the source account would be negative (ISO 8601). */
  submitErrorDay?: string | null;
}

/**
 * Creation only: the two accounts and both leg amounts are fixed once the
 * transfer exists, exactly like a plain transaction's asset and account, so
 * this form never receives an existing transfer to edit.
 */
export function TransferForm({
  accounts,
  defaults,
  onSubmit,
  pending,
  submitError,
  submitErrorDay,
}: TransferFormProps) {
  const { t } = useTranslation();
  const errorId = useId();
  const today = useWorkspaceToday();
  const lockedSourceAccountId = defaults?.lockedSourceAccountId;
  const { values, set, replace } = useTransferFormValues(accounts, today, defaults);
  const suggestion = useAppliedTransferSuggestion(replace, lockedSourceAccountId);
  const destinationAccounts = lockedSourceAccountId
    ? accounts.filter(
        (account) => account.status === 'ACTIVE' && account.id !== lockedSourceAccountId,
      )
    : accounts;
  const destination = accounts.find((account) => account.id === values.targetAccountId);
  const source = accounts.find((account) => account.id === values.sourceAccountId);
  const [showErrors, setShowErrors] = useState(false);
  const errors = validateTransferValues(values, accounts, today);
  const crossAsset = isCrossAssetTransfer(values, accounts);
  const { sourceAfter, targetAfter } = balancesAfterTransfer({
    crossAsset,
    destination,
    errors,
    source,
    values,
  });
  const shortfall = transferOverdraws({ errors, source, today, values });
  const refused = submitError === 'insufficientBalance';
  const insufficientDay = refused ? (submitErrorDay ?? null) : shortfall ? values.bookedOn : null;
  const insufficient = refused || shortfall;
  const sourceAsset = accounts.find((account) => account.id === values.sourceAccountId)?.assetCode;
  const targetAsset = accounts.find((account) => account.id === values.targetAccountId)?.assetCode;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }

    onSubmit(transferRequest(values, accounts));
  }

  return (
    <ModalForm className={formStyles.form} noValidate onSubmit={submit}>
      {submitError && !refused ? (
        <TransactionSubmitError
          accountId={values.sourceAccountId}
          className="form-alert"
          kind={submitError}
        />
      ) : null}

      <FormGrid>
        <TransferAccountField
          accounts={accounts}
          after={insufficient ? null : sourceAfter}
          autoFocus={!lockedSourceAccountId}
          disabled={pending || Boolean(lockedSourceAccountId)}
          error={showErrors && errors.sourceAccountId}
          errorId={`${errorId}-sourceAccountId`}
          errorLabel={t('transactions.transfer.validation.sourceAccount')}
          label={t('transactions.transfer.fields.sourceAccount')}
          onChange={(id) => set('sourceAccountId', id)}
          value={values.sourceAccountId}
        />

        <TransferAccountField
          accounts={destinationAccounts}
          after={targetAfter}
          autoFocus={Boolean(lockedSourceAccountId)}
          disabled={pending}
          error={showErrors && errors.targetAccountId}
          errorId={`${errorId}-targetAccountId`}
          errorLabel={t('transactions.transfer.validation.targetAccount')}
          label={t('transactions.transfer.fields.targetAccount')}
          onChange={(id) => set('targetAccountId', id)}
          value={values.targetAccountId}
        />

        <TransferLabelField
          accounts={accounts}
          appliedOn={suggestion.applied?.lastBookedOn ?? null}
          disabled={pending}
          errorId={`${errorId}-label`}
          invalid={showErrors && Boolean(errors.label)}
          onApply={suggestion.apply}
          onChange={(label) => {
            suggestion.forget();
            set('label', label);
          }}
          value={values.label}
        />

        <TransferAmountField
          disabled={pending}
          error={
            showErrors && errors.sourceAmountValue
              ? t('transactions.transfer.validation.sourceAmount')
              : null
          }
          insufficient={insufficient ? { day: insufficientDay, refused } : null}
          label={withAssetCode(t('transactions.transfer.fields.sourceAmount'), sourceAsset)}
          onChange={(value) => set('sourceAmountValue', value)}
          value={values.sourceAmountValue}
          variation={suggestion.applied?.amountVariation ?? null}
        />

        {crossAsset ? (
          <TransferAmountField
            disabled={pending}
            error={
              showErrors && errors.targetAmountValue
                ? t('transactions.transfer.validation.targetAmount')
                : null
            }
            label={withAssetCode(t('transactions.transfer.fields.targetAmount'), targetAsset)}
            onChange={(value) => set('targetAmountValue', value)}
            value={values.targetAmountValue}
          />
        ) : null}

        <label>
          <span>{t('transactions.transfer.fields.bookedOn')}</span>
          <input
            disabled={pending}
            aria-describedby={showErrors && errors.bookedOn ? `${errorId}-bookedOn` : undefined}
            aria-invalid={showErrors && errors.bookedOn ? true : undefined}
            onChange={(event) => set('bookedOn', event.target.value)}
            type="date"
            value={values.bookedOn}
          />
          {showErrors && errors.bookedOn ? (
            <small id={`${errorId}-bookedOn`}>
              {t('transactions.transfer.validation.bookedOn')}
            </small>
          ) : null}
        </label>

        <TransferAdditionalFields
          values={values}
          errors={errors}
          showErrors={showErrors}
          disabled={pending}
          sourceAsset={sourceAsset}
          set={set}
        />
      </FormGrid>

      <ModalActions>
        <button className="primary-action" disabled={pending} type="submit">
          {t(pending ? 'transactions.transfer.saving' : 'transactions.transfer.save')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}

/** Every decimal travels with its asset code, so the label names it too, once an account is picked. */
function withAssetCode(label: string, assetCode: string | undefined): string {
  return assetCode === undefined ? label : `${label} (${assetCode})`;
}
