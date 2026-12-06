import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import type { EmergencyFundPolicy, UpdateEmergencyFundPolicyRequest } from '@cadran/api-client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkspaceBaseCurrency } from '@/features/auth/useWorkspaceBaseCurrency';
import { Tabs } from '@/components/ui/tabs/Tabs';
import type { GoalErrorKind } from '@/features/goals/goalError';
import {
  draftFromPolicy,
  policyRequest,
  policyValidity,
  type PolicyDraft,
} from './emergencyFundPolicyFields';
import { EmergencyFundSettingsFields } from './EmergencyFundSettingsFields';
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
  const [tab, setTab] = useState('settings');
  const [focusTab, setFocusTab] = useState(0);
  const formRef = useRef<HTMLFieldSetElement>(null);
  const settingsInvalid = showErrors && Object.values(validity).some((valid) => !valid);
  const accountsInvalid = submitError === 'invalid_emergency_fund_account';
  const errorMark = (
    <span className={styles.tabError}>
      <span aria-hidden="true">!</span>
      <span className="sr-only">{t('goals.emergencyFund.tabError')}</span>
    </span>
  );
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
      setTab('settings');
      setFocusTab((count) => count + 1);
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

  // A refused save brings the first tab holding an error into view and its label into focus.
  useEffect(() => {
    if (focusTab > 0)
      formRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, [focusTab]);
  useEffect(() => {
    if (accountsInvalid && !settingsInvalid) {
      setTab('accounts');
      setFocusTab((count) => count + 1);
    }
  }, [accountsInvalid, settingsInvalid, submitError]);

  return (
    <ModalForm className={styles.form} noValidate onSubmit={submit}>
      <fieldset
        className={styles.frozen}
        ref={formRef}
        disabled={policy === null || pending}
        inert={policy === null}
      >
        {submitError ? (
          <p className={styles.alert} role="alert">
            {t(`goals.emergencyFund.errors.${policyErrorKey(submitError)}`)}
          </p>
        ) : null}
        <Tabs
          activeId={tab}
          label={t('goals.emergencyFund.policyTitle')}
          onActiveChange={setTab}
          tabs={[
            {
              id: 'settings',
              label: t('goals.emergencyFund.tabs.settings'),
              suffix: settingsInvalid ? errorMark : undefined,
              content: (
                <div className={styles.tabContent}>
                  <EmergencyFundSettingsFields
                    draft={draft}
                    loaded={policy !== null}
                    patch={patch}
                    showErrors={showErrors}
                    validity={validity}
                  />
                </div>
              ),
            },
            {
              id: 'accounts',
              label: t('goals.emergencyFund.tabs.accounts'),
              suffix: (
                <>
                  <span className={styles.tabCount}>{policy === null ? '' : selected.length}</span>
                  {accountsInvalid ? errorMark : null}
                </>
              ),
              content: (
                <div className={styles.tabContent}>
                  <FundAccountsFieldset
                    data={policy === null ? null : fundAccounts}
                    onChange={setSelection}
                    selected={selected}
                  />
                </div>
              ),
            },
          ]}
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
