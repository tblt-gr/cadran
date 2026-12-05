import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useShownInterfacePreferences } from '@/features/settings/interface/useInterfacePreferences';
import i18n, { setLanguage } from '@/i18n';
import { invalidateServerTextReads } from '@/lib/queryInvalidation';

/**
 * Applies the stored language, a change still being saved included, so a choice shows at once and
 * a refused one returns to the previous language. It rewrites the mirror the sign-in screen reads;
 * until the preference is read, the mirrored choice stays.
 */
export function useStoredLanguage(): void {
  const queryClient = useQueryClient();
  const language = useShownInterfacePreferences()?.language;

  useEffect(() => {
    if (language === undefined) return;
    const changed = language !== i18n.language;
    setLanguage(language)
      .then(() => (changed ? invalidateServerTextReads(queryClient) : undefined))
      // A dictionary that fails to load leaves the previous language active.
      .catch(() => undefined);
  }, [language, queryClient]);
}
