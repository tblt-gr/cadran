import { QueryClient } from '@tanstack/react-query';

/**
 * The application's query defaults. A refused request is final: retrying a 4xx only delays the
 * error panel, and the panel's button is the retry.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}
