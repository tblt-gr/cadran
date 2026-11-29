import type { CategorizationRuleConditions } from '@cadran/api-client';
import { compareDecimals, isCanonicalDecimal } from '@/lib/decimal';

export interface RuleFormValidationInput {
  conditions: CategorizationRuleConditions;
  effectiveFrom: string;
  effectiveTo: string;
  label: string;
  priority: string;
  targetCategoryId: string;
}

export interface RuleFormValidation {
  amountInvalid: boolean;
  cleanLabel: string;
  conditionsInvalid: boolean;
  isValid: boolean;
  labelInvalid: boolean;
  parsedPriority: number;
  periodInvalid: boolean;
  priorityInvalid: boolean;
  targetInvalid: boolean;
  textInvalid: boolean;
}

/** A rule with no condition at all would match every transaction, which is never intended. */
export function hasCondition(conditions: CategorizationRuleConditions): boolean {
  return Boolean(
    conditions.text?.predicates.some((predicate) => predicate.value.trim() !== '') ||
    conditions.mcc ||
    conditions.direction ||
    conditions.amount?.min ||
    conditions.amount?.max,
  );
}

/**
 * The rule form's field-level validity, computed together because several
 * checks (the exact amount range, the effective period) compare more than
 * one field.
 */
export function validateRuleForm({
  conditions,
  effectiveFrom,
  effectiveTo,
  label,
  priority,
  targetCategoryId,
}: RuleFormValidationInput): RuleFormValidation {
  const cleanLabel = label.trim();
  const parsedPriority = Number.parseInt(priority, 10);
  const labelInvalid = cleanLabel.length < 1 || [...cleanLabel].length > 80;
  const priorityInvalid = !/^\d{1,3}$/.test(priority) || parsedPriority < 1 || parsedPriority > 999;
  const conditionsInvalid = !hasCondition(conditions);
  const textInvalid = Boolean(
    conditions.text &&
    (conditions.text.predicates.length > 20 ||
      conditions.text.predicates.some(
        (predicate) => predicate.value.trim() === '' || predicate.value.length > 120,
      )),
  );
  const amount = conditions.amount;
  // An empty bound is left unconstrained; a filled one must be canonical before it is compared.
  // The server's range check remains the authority.
  const boundsInvalid = [amount?.min, amount?.max].some(
    (bound) => typeof bound === 'string' && !isCanonicalDecimal(bound),
  );
  const amountInvalid = Boolean(
    amount &&
    (boundsInvalid ||
      amount.assetCode === '' ||
      (amount.min === null && amount.max === null) ||
      (amount.min !== null && amount.max !== null && compareDecimals(amount.min, amount.max) > 0)),
  );
  const periodInvalid = effectiveFrom === '' || (effectiveTo !== '' && effectiveTo < effectiveFrom);
  const targetInvalid = targetCategoryId === '';

  return {
    amountInvalid,
    cleanLabel,
    conditionsInvalid,
    isValid: !(
      labelInvalid ||
      priorityInvalid ||
      targetInvalid ||
      conditionsInvalid ||
      textInvalid ||
      amountInvalid ||
      periodInvalid
    ),
    labelInvalid,
    parsedPriority,
    periodInvalid,
    priorityInvalid,
    targetInvalid,
    textInvalid,
  };
}
