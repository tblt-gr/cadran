import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import type { AccountReconciliation, AccountReconciliationResolution } from '@cadran/api-client';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '@/lib/decimal';
import styles from './ResolutionForm.module.css';

const CHOICES: AccountReconciliationResolution[] = ['MATCH', 'OVERRIDE', 'ADJUST'];

interface ResolutionFormProps {
  /** A closed account takes no correcting entry: the choice says why it is off. */
  closed: boolean;
  pending: boolean;
  reconciliation: AccountReconciliation;
  onSubmit: (resolution: AccountReconciliationResolution) => void;
}

/**
 * Chooses how the closing balance is reconciled. Only the resolutions the
 * server offers can be picked; accepting a non-zero discrepancy needs an
 * explicit confirmation naming what it does.
 */
export function ResolutionForm({ closed, pending, reconciliation, onSubmit }: ResolutionFormProps) {
  const { i18n, t } = useTranslation();
  const [choice, setChoice] = useState<AccountReconciliationResolution | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const offered = new Set(reconciliation.availableResolutions);
  const discrepancy = reconciliation.discrepancy;

  if (offered.size === 0) {
    return null;
  }

  const ready = choice !== null && (choice !== 'OVERRIDE' || confirmed);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (choice !== null && ready) {
      onSubmit(choice);
      return;
    }
    setAttempted(true);
  }

  return (
    <ModalForm className={styles.form} onSubmit={submit}>
      <fieldset className={styles.choices}>
        <legend>{t('accounts.reconciliation.resolution.legend')}</legend>
        {CHOICES.map((value) => (
          <label className={styles.choice} key={value}>
            <input
              checked={choice === value}
              disabled={!offered.has(value) || pending}
              name="reconciliation-resolution"
              onChange={() => {
                setChoice(value);
                setConfirmed(false);
              }}
              type="radio"
              value={value}
            />
            <span>
              {t(`accounts.reconciliation.resolution.${value}.label`)}
              <small>
                {closed && value === 'ADJUST'
                  ? t('accounts.reconciliation.resolution.ADJUST.closed')
                  : t(`accounts.reconciliation.resolution.${value}.hint`)}
              </small>
            </span>
          </label>
        ))}
      </fieldset>

      {choice === 'ADJUST' && discrepancy !== null ? (
        <p className={styles.note}>
          {t('accounts.reconciliation.resolution.adjustNote', {
            amount: formatAmount(discrepancy.value, discrepancy.assetCode, i18n.language),
          })}
        </p>
      ) : null}

      {choice === 'OVERRIDE' ? (
        <label className={styles.confirm}>
          <input
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            type="checkbox"
          />
          <span>{t('accounts.reconciliation.resolution.overrideConfirm')}</span>
        </label>
      ) : null}

      {attempted && !ready ? (
        <p className={styles.alert} role="alert">
          {t(
            choice === null
              ? 'accounts.reconciliation.resolution.errors.choose'
              : 'accounts.reconciliation.resolution.errors.confirm',
          )}
        </p>
      ) : null}

      <ModalActions>
        <button className="primary-action" disabled={pending} type="submit">
          {t(pending ? 'accounts.reconciliation.reconciling' : 'accounts.reconciliation.reconcile')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}
