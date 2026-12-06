import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/queryClient';
import type { ReactNode } from 'react';

/** The group identities as the colour hook reads them: a group listed here has a custom colour. */
export function setChosenColours(client: QueryClient, custom: Record<string, string>): void {
  client.setQueryData(
    ['account-groups', 'identities'],
    new Map(
      Object.entries(custom).map(([id, color]) => [
        id,
        { id, colorMode: 'CUSTOM', parentId: null, resolvedColor: color, color },
      ]),
    ),
  );
}

export function chosenColoursClient(custom: Record<string, string> = {}): QueryClient {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, staleTime: Infinity, gcTime: Infinity },
  });
  setChosenColours(client, custom);
  return client;
}

/**
 * Wraps a component in a query cache that already holds the group identities, so it renders the
 * colours the owner chose at once: a group listed here has a custom colour, any other has none.
 */
export function withChosenColours(node: ReactNode, custom: Record<string, string> = {}): ReactNode {
  return <QueryClientProvider client={chosenColoursClient(custom)}>{node}</QueryClientProvider>;
}
