import { unwrap } from '@/lib/apiRequest';
import { archiveCategorizationRule, type CategorizationRule } from '@cadran/api-client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { categorizationRuleRequestError } from '@/features/categories/rules/categorizationRuleError';
import { useRefreshCategorizationData } from '@/features/categories/rules/refreshCategorizationData';

/**
 * Archiving one categorization rule, confirmed against the version the
 * caller last saw so a rule changed elsewhere in the meantime is refused
 * instead of archived blind.
 */
export function useRuleArchive(onArchived: () => void) {
  const refresh = useRefreshCategorizationData();
  const [target, setTarget] = useState<CategorizationRule | null>(null);

  const archive = useMutation({
    mutationFn: async (rule: CategorizationRule) => {
      const result = await withCsrfRetry(() =>
        archiveCategorizationRule({
          path: { id: rule.id },
          body: { version: rule.version },
        }),
      );
      return unwrap(result, categorizationRuleRequestError);
    },
    onError: async () => refresh(),
    onSuccess: async () => {
      setTarget(null);
      onArchived();
      await refresh();
    },
  });

  return {
    archive,
    close: () => {
      setTarget(null);
      archive.reset();
    },
    open: (rule: CategorizationRule) => {
      archive.reset();
      setTarget(rule);
    },
    target,
  };
}
