import { assertOk, problemError, ProblemError } from '@/lib/apiRequest';
import i18n from '@/i18n';
import type { QueryFamily } from '@/lib/queryFamilies';
import { invalidateFamilies, invalidatePortfolioReads } from '@/lib/queryInvalidation';
import type { ParseKeys } from 'i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
type Result = { data?: unknown; response?: Response; error?: unknown };
const messageCodes = new Set([
  'stale_contract_version',
  'life_insurance_contract_exists',
  'fee_terms_exist',
  'euro_fund_rate_exists',
  'invalid_contract_field',
  'invalid_contract_date',
  'invalid_fee_rate',
  'invalid_fee_terms_date',
  'invalid_euro_fund_rate',
  'instrument_not_euro_fund',
  'fee_terms_limit_reached',
  'euro_fund_rates_limit_reached',
]);
export function lifeInsuranceError(error: unknown): string | undefined {
  if (!error) return undefined;
  if (error instanceof ProblemError && error.code && messageCodes.has(error.code))
    return i18n.t(`portfolio.lifeInsurance.errors.${error.code}` as ParseKeys);
  return i18n.t('portfolio.lifeInsurance.errors.saveFailed');
}
export function useLifeInsuranceMutation<T>(
  accountId: string,
  action: (body: T) => Promise<Result>,
  onSaved: () => void,
  relatedFamilies: readonly QueryFamily[] = [],
) {
  const client = useQueryClient();
  const refresh = () => invalidatePortfolioReads(client, accountId, { operations: true });
  return useMutation({
    mutationFn: async (body: T) => {
      const result = await action(body);
      assertOk(result, problemError);
      return result.data;
    },
    onSuccess: async () => {
      await Promise.all([refresh(), invalidateFamilies(client, relatedFamilies)]);
      onSaved();
    },
    onError: async (error) => {
      if (
        error instanceof ProblemError &&
        (error.code === 'stale_contract_version' || error.code === 'life_insurance_contract_exists')
      )
        await refresh();
    },
  });
}
