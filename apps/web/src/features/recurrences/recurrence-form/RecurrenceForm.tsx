import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import { FormField } from '@/components/ui/form-layout/FormField';
import type {
  Account,
  CreateRecurrenceRequest,
  Recurrence,
  RecurrenceCandidate,
  UpdateRecurrenceRequest,
} from '@cadran/api-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRecurrenceCategory } from '@/features/recurrences/useRecurrenceCategory';
import {
  hasRecordedAmount,
  SignedAmountHint,
} from '@/components/ui/signed-amount-hint/SignedAmountHint';
import { isCanonicalDecimal, isCanonicalUnsignedDecimal, isZeroDecimal } from '@/lib/decimal';
import { toSignedAmount } from '@/lib/signedAmount';
import {
  categoryTypeFor,
  initialValues,
  validDay,
  withDirection,
  type FormValues,
} from './recurrenceFormValues';
import { RecurrenceAdvancedFields } from './RecurrenceAdvancedFields';
import { recurrenceRequest } from './recurrenceRequest';
import { RecurrenceScheduleFields } from './RecurrenceScheduleFields';
import { RecurrenceTransactionFields } from './RecurrenceTransactionFields';
import styles from './RecurrenceForm.module.css';

interface RecurrenceFormProps {
  accounts: Account[];
  candidate?: RecurrenceCandidate;
  onSubmit: (body: CreateRecurrenceRequest | UpdateRecurrenceRequest) => void;
  pending: boolean;
  recurrence?: Recurrence;
  submitError: string | null;
}

/** Pure modal child: the schedule fields never create their own surface or focus trap. */
export function RecurrenceForm({
  accounts,
  candidate,
  onSubmit,
  pending,
  recurrence,
  submitError,
}: RecurrenceFormProps) {
  const { t } = useTranslation();
  const amountHintId = useId();
  const [values, setValues] = useState(() => initialValues(accounts, candidate, recurrence));
  const [showErrors, setShowErrors] = useState(false);
  const editing = recurrence !== undefined;
  const direction = values.direction === '' ? null : values.direction;
  const expectedAmount = toSignedAmount(values.expectedAmount, direction);
  const baseErrors = {
    accountId: values.accountId === '',
    amountTolerance: !isCanonicalUnsignedDecimal(values.amountTolerance),
    dayOfPeriod: !validDay(values.dayOfPeriod, values.intervalKind),
    expectedAmount: !isCanonicalDecimal(expectedAmount) || isZeroDecimal(expectedAmount),
    firstExpectedOn: !/^\d{4}-\d{2}-\d{2}$/.test(values.firstExpectedOn),
    label: values.label.trim() === '' || values.label.trim().length > 80,
  };
  // The sign typed in the amount decides when no direction is chosen, like the server does.
  const effectiveDirection =
    direction ??
    (baseErrors.expectedAmount ? '' : expectedAmount.startsWith('-') ? 'OUTFLOW' : 'INFLOW');
  const expectedCategoryType = categoryTypeFor(effectiveDirection);
  const saved = useRecurrenceCategory(recurrence?.categoryId ?? null);
  const categoryType = values.categoryType ?? (values.categoryId === saved?.id ? saved.type : null);
  const errors = {
    ...baseErrors,
    categoryId:
      values.categoryId !== '' &&
      categoryType !== null &&
      expectedCategoryType !== undefined &&
      categoryType !== expectedCategoryType,
  };
  const invalid = Object.values(errors).some(Boolean);

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function changeDirection(next: FormValues['direction']) {
    setValues((current) => withDirection(current, next, categoryType));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (invalid) {
      setShowErrors(true);
      return;
    }

    onSubmit(recurrenceRequest(values, expectedAmount, recurrence));
  }

  return (
    <ModalForm className={styles.form} noValidate onSubmit={submit}>
      <p className={styles.forecast}>{t('recurrences.form.forecast')}</p>
      {submitError ? (
        <p className="form-alert" role="alert">
          {submitError}
        </p>
      ) : null}
      <FormGrid>
        <FormField
          error={showErrors && errors.accountId ? t('recurrences.validation.account') : undefined}
          label={t('recurrences.fields.account')}
        >
          {({ fieldId, describedBy }) => (
            <select
              aria-describedby={describedBy}
              aria-invalid={showErrors && errors.accountId ? true : undefined}
              disabled={editing}
              id={fieldId}
              onChange={(event) => set('accountId', event.target.value)}
              value={values.accountId}
            >
              <option value="">{t('recurrences.form.selectAccount')}</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.label}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          error={
            showErrors && errors.firstExpectedOn ? t('recurrences.validation.date') : undefined
          }
          hint={editing ? t('recurrences.form.firstExpectedOnEditHint') : undefined}
          label={t('recurrences.fields.firstExpectedOn')}
        >
          {({ fieldId, describedBy }) => (
            <input
              aria-describedby={describedBy}
              aria-invalid={showErrors && errors.firstExpectedOn ? true : undefined}
              id={fieldId}
              onChange={(event) => set('firstExpectedOn', event.target.value)}
              type="date"
              value={values.firstExpectedOn}
            />
          )}
        </FormField>
        <FormField
          error={showErrors && errors.label ? t('recurrences.validation.label') : undefined}
          label={t('recurrences.fields.label')}
        >
          {({ fieldId, describedBy }) => (
            <input
              aria-describedby={describedBy}
              aria-invalid={showErrors && errors.label ? true : undefined}
              data-autofocus
              id={fieldId}
              onChange={(event) => set('label', event.target.value)}
              value={values.label}
            />
          )}
        </FormField>
        <FormField
          error={
            showErrors && errors.expectedAmount ? t('recurrences.validation.amount') : undefined
          }
          // An invalid amount records nothing, so the figure and the error never compete.
          hint={
            hasRecordedAmount(values.expectedAmount) ? (
              <SignedAmountHint
                assetCode={
                  accounts.find((account) => account.id === values.accountId)?.assetCode ?? ''
                }
                direction={direction}
                id={amountHintId}
                recordedOnly
                typed={values.expectedAmount}
              />
            ) : undefined
          }
          label={t('recurrences.fields.amount')}
        >
          {({ fieldId, describedBy }) => (
            <input
              aria-describedby={describedBy}
              aria-invalid={showErrors && errors.expectedAmount ? true : undefined}
              autoComplete="off"
              id={fieldId}
              inputMode="decimal"
              onChange={(event) => set('expectedAmount', event.target.value)}
              spellCheck={false}
              value={values.expectedAmount}
            />
          )}
        </FormField>

        <label>
          <span>{t('recurrences.fields.direction')}</span>
          <select
            onChange={(event) => changeDirection(event.target.value as FormValues['direction'])}
            value={values.direction}
          >
            <option value="OUTFLOW">{t('recurrences.directions.OUTFLOW')}</option>
            <option value="INFLOW">{t('recurrences.directions.INFLOW')}</option>
          </select>
        </label>
        <RecurrenceTransactionFields
          advancedFilled={values.counterparty !== '' || values.amountTolerance !== '0'}
          advancedInvalid={showErrors && errors.amountTolerance}
          autoCreate={values.autoCreate}
          categoryError={showErrors && errors.categoryId}
          categoryId={values.categoryId}
          categoryType={expectedCategoryType}
          note={values.note}
          onCategoryChange={(categoryId, category) =>
            setValues((current) => ({
              ...current,
              categoryId,
              categoryLabel: category?.label ?? null,
              categoryType: category?.type ?? null,
            }))
          }
          onChange={set}
          paymentMethod={values.paymentMethod}
          schedule={
            <RecurrenceScheduleFields
              dayInvalid={showErrors && errors.dayOfPeriod}
              dayOfPeriod={values.dayOfPeriod}
              intervalKind={values.intervalKind}
              onChange={set}
            />
          }
          selected={{
            color: saved?.effectiveColor,
            icon: saved?.effectiveIcon,
            label: values.categoryLabel ?? saved?.label,
          }}
        >
          <RecurrenceAdvancedFields
            amountTolerance={values.amountTolerance}
            counterparty={values.counterparty}
            onChange={set}
            toleranceInvalid={showErrors && errors.amountTolerance}
          />
        </RecurrenceTransactionFields>
      </FormGrid>
      <ModalActions>
        <button className="primary-action" disabled={pending} type="submit">
          {t(pending ? 'recurrences.form.saving' : 'recurrences.form.save')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}
