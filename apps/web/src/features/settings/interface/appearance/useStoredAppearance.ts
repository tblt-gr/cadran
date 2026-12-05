import { useEffect } from 'react';
import { applyAppearance } from '@/lib/appearance';
import { useShownInterfacePreferences } from '@/features/settings/interface/useInterfacePreferences';

/**
 * Applies the stored theme and colour, a change still being saved included, so a choice shows at
 * once and a refused one returns to the previous look. Until read, the mirrored choice stays.
 */
export function useStoredAppearance(): void {
  const shown = useShownInterfacePreferences();
  const theme = shown?.theme;
  const accent = shown?.accent;

  useEffect(() => {
    if (theme !== undefined && accent !== undefined) applyAppearance(theme, accent);
  }, [theme, accent]);
}
