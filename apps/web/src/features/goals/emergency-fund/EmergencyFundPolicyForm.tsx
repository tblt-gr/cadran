import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import type { EmergencyFundPolicy, UpdateEmergencyFundPolicyRequest } from '@cadran/api-client';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkspaceBaseCurrency } from '@/features/auth/useWorkspaceBaseCurrency';
import { AmountInput } from '@/features/goals/AmountInput';
import type { GoalErrorKind } from '@/features/goals/goalError';
import {
  draftFromPolicy,
  policyRequest,
  policyValidity,
  type PolicyDraft,
} from './emergencyFundPolicyFields';
import { EssentialCategories } from './essential-categories/EssentialCategories';
import { FundAccountsFieldset } from './fund-accounts/FundAccountsFieldset';
import type { FundAccounts } from './fund-accounts/useFundAccounts';
import styles from './EmergencyFund.module.css';

interface Props {
  policy: EmergencyFundPolicy | null;
  fundAccounts: FundAccounts | null;
  onSubmit: (body: UpdateEmergencyFundPolicyRequest) => void;
  pending: boolean;
  submitError: GoalErrorKind | null;
}

function policyErrorKey(
  kind: GoalErrorKind,
): 'conflict' | 'invalid' | 'invalid_emergency_fund_category' | 'invalid_emergency_fund_account' {
  return kind === 'conflict' ||
    kind === 'invalid_emergency_fund_category' ||
    kind === 'invalid_emergency_fund_account'
    ? kind
    : 'invalid';
}

/** The policy fields; the modal around it owns the title, the loading state and the save. */
export function EmergencyFundPolicyForm({
  policy,
  fundAccounts,
  onSubmit,
  pending,
  submitError,
}: Props) {
  const { t } = useTranslation();
  const baseCurrency = useWorkspaceBaseCurrency();
  const [draft, setDraft] = useState<PolicyDraft>(() =>
    policy
      ? draftFromPolicy(policy)
      : {
          essentialMode: 'AXIS',
          categories: [],
          referenceMode: 'PREVIOUS_YEAR',
          trailingMonths: '',
          targetMonths: '',
          targetMode: 'MONTHS',
          targetAmount: '',
          targetRatioPercent: '',
        },
  );
  const [showErrors, setShowErrors] = useState(false);
  // `null` until a box is touched: an untouched list is never sent, so it cannot undo a change
  // made meanwhile from an account form.
  const [selection, setSelection] = useState<string[] | null>(null);
  const selected = selection ?? policy?.accountIds ?? [];
  const validity = policyValidity(draft);
  const flag = (valid: boolean) => (showErrors && !valid ? true : undefined);
  const patch = (changes: Partial<PolicyDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (policy === null) return;
    if (
      !validity.categories ||
      !validity.trailingMonths ||
      !validity.targetMonths ||
      !validity.targetAmount ||
      !validity.targetRatio
    ) {
      setShowErrors(true);
      return;
    }
    const body = policyRequest(
      draft,
      policy.version,
      policy.targetAmount?.assetCode ?? baseCurrency,
    );
    const changed =
      selection !== null &&
      (selection.length !== policy.accountIds.length ||
        selection.some((id) => !policy.accountIds.includes(id)));
    onSubmit(changed ? { ...body, accountIds: selection } : body);
  };

  return (
    <ModalForm className={styles.form} noValidate onSubmit={submit}>
      <fieldset
        className={styles.frozen}
        disabled={policy === null || pending}
        inert={policy === null}
      >
        {submitError ? (
          <p className={styles.alert} role="alert">
            {t(`goals.emergencyFund.errors.${policyErrorKey(submitError)}`)}
          </p>
        ) : null}
        <FormGrid>
          <fieldset className={styles.radios}>
            <legend>{t('goals.emergencyFund.essentialMode')}</legend>
            {(['AXIS', 'CATEGORIES'] as const).map((mode) => (
              <label key={mode}>
                <input
                  checked={policy !== null && draft.essentialMode === mode}
                  data-autofocus={mode === 'AXIS' ? true : undefined}
                  name="essentialMode"
                  onChange={() => patch({ essentialMode: mode })}
                  type="radio"
                />
                <span>{t(`goals.emergencyFund.essentialModes.${mode}`)}</span>
              </label>
            ))}
          </fieldset>
          {draft.essentialMode === 'CATEGORIES' ? (
            <EssentialCategories
              categories={draft.categories}
              invalid={showErrors && !validity.categories}
              onChange={(categories) => patch({ categories })}
            />
          ) : null}
        </FormGrid>
        <FormGrid>
          <fieldset className={styles.radios}>
            <legend>{t('goals.emergencyFund.referenceMode')}</legend>
            {(['PREVIOUS_YEAR', 'TRAILING_MONTHS'] as const).map((mode) => (
              <label key={mode}>
                <input
                  checked={policy !== null && draft.referenceMode === mode}
                  name="referenceMode"
                  onChange={() => patch({ referenceMode: mode })}
                  type="radio"
                />
                <span>{t(`goals.emergencyFund.referenceModes.${mode}`)}</span>
              </label>
            ))}
          </fieldset>
          {draft.referenceMode === 'TRAILING_MONTHS' ? (
            <label>
              <span>{t('goals.emergencyFund.trailingMonths')}</span>
              <input
                aria-invalid={flag(validity.trailingMonths)}
                inputMode="numeric"
                onChange={(event) => patch({ trailingMonths: event.target.value })}
                value={draft.trailingMonths}
              />
              {showErrors && !validity.trailingMonths ? (
                <small className={styles.fieldError}>
                  {t('goals.emergencyFund.validation.trailingMonths')}
                </small>
              ) : null}
            </label>
          ) : null}
        </FormGrid>
        <FormGrid>
          <fieldset className={styles.radios}>
            <legend>{t('goals.emergencyFund.targetMode')}</legend>
            {(['MONTHS', 'AMOUNT', 'INCOME_RATIO'] as const).map((mode) => (
              <label key={mode}>
                <input
                  checked={policy !== null && draft.targetMode === mode}
                  name="targetMode"
                  onChange={() => patch({ targetMode: mode })}
                  type="radio"
                />
                <span>{t(`goals.emergencyFund.targetModes.${mode}`)}</span>
              </label>
            ))}
          </fieldset>
          {draft.targetMode === 'MONTHS' ? (
            <label>
              <span>{t('goals.emergencyFund.targetMonths')}</span>
              {policy === null ? (
                <SkeletonBlock />
              ) : (
                <input
                  aria-invalid={flag(validity.targetMonths)}
                  inputMode="decimal"
                  onChange={(event) => patch({ targetMonths: event.target.value })}
                  value={draft.targetMonths}
                />
              )}
              {showErrors && !validity.targetMonths ? (
                <small className={styles.fieldError}>
                  {t('goals.emergencyFund.validation.targetMonths')}
                </small>
              ) : null}
            </label>
          ) : null}
          {draft.targetMode === 'AMOUNT' ? (
            <label>
              <span>{t('goals.emergencyFund.targetAmount')}</span>
              <AmountInput
                aria-label={t('goals.emergencyFund.targetAmount')}
                invalid={Boolean(flag(validity.targetAmount))}
                onChange={(targetAmount) => patch({ targetAmount })}
                value={draft.targetAmount}
              />
              {showErrors && !validity.targetAmount ? (
                <small className={styles.fieldError}>
                  {t('goals.emergencyFund.validation.targetAmount')}
                </small>
              ) : null}
            </label>
          ) : null}
          {draft.targetMode === 'INCOME_RATIO' ? (
            <label>
              <span>{t('goals.emergencyFund.targetRatio')}</span>
              <input
                aria-invalid={flag(validity.targetRatio)}
                inputMode="decimal"
                onChange={(event) => patch({ targetRatioPercent: event.target.value })}
                value={draft.targetRatioPercent}
              />
              <small className={styles.hint}>{t('goals.emergencyFund.targetRatioHint')}</small>
              {showErrors && !validity.targetRatio ? (
                <small className={styles.fieldError}>
                  {t('goals.emergencyFund.validation.targetRatio')}
                </small>
              ) : null}
            </label>
          ) : null}
        </FormGrid>
        <FundAccountsFieldset
          data={policy === null ? null : fundAccounts}
          onChange={setSelection}
          selected={selected}
        />
      </fieldset>
      <ModalActions>
        <button className="primary-action" disabled={policy === null || pending} type="submit">
          {t('goals.emergencyFund.save')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}
