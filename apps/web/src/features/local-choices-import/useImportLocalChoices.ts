import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useSession } from '@/features/auth/useSession';
import { hasLocalChoices } from './localChoices';

/** Runs the one-time import for the owner, loaded only when there is something to import. */
export function useImportLocalChoices(): void {
  const client = useQueryClient();
  const owner = useSession().data?.workspace?.role === 'OWNER';
  const started = useRef(false);

  useEffect(() => {
    if (!owner || started.current || !hasLocalChoices()) return;
    started.current = true;
    void import('./importLocalChoices')
      .then(({ importLocalChoices }) => importLocalChoices(client))
      // A missing chunk leaves the keys for the next load.
      .catch(() => undefined);
  }, [owner, client]);
}
