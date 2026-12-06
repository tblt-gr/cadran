import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { useTranslation } from 'react-i18next';
import { AmountInput } from '@/features/goals/AmountInput';
import type { PolicyDraft, PolicyValidity } from './emergencyFundPolicyFields';
import { EssentialCategories } from './essential-categories/EssentialCategories';
import styles from './EmergencyFund.module.css';

interface Props {
  draft: PolicyDraft;
  validity: PolicyValidity;
  showErrors: boolean;
  /** `false` while the policy loads: the choices stay real but none is checked. */
  loaded: boolean;
  patch: (changes: Partial<PolicyDraft>) => void;
}

/** The "Settings" tab of the policy modal: essential spending, reference period and target. */
export function EmergencyFundSettingsFields({ draft, validity, showErrors, loaded, patch }: Props) {
  const { t } = useTranslation();
  const flag = (valid: boolean) => (showErrors && !valid ? true : undefined);

  return (
    <>
      <FormGrid>
        <fieldset className={styles.radios}>
          <legend>{t('goals.emergencyFund.essentialMode')}</legend>
          {(['AXIS', 'CATEGORIES'] as const).map((mode) => (
            <label key={mode}>
              <input
                checked={loaded && draft.essentialMode === mode}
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
                checked={loaded && draft.referenceMode === mode}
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
                checked={loaded && draft.targetMode === mode}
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
            {!loaded ? (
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
    </>
  );
}
