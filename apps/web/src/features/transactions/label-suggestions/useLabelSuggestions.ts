import { suggestTransactionLabels } from '@cadran/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { problemError, unwrap } from '@/lib/apiRequest';
import type { SuggestionKind, SuggestionOfKind } from './labelSuggestion';

const DEBOUNCE_MS = 200;
const STALE_MS = 30_000;

/** The bounds of the server query: a text outside them is never asked. */
function searchable(text: string): boolean {
  const length = [...text].length;

  return length >= 2 && length <= 100;
}

/**
 * The previous entries matching what is being typed, asked once the typing pauses. The results of
 * the previous text stay while the next ones load; a refusal or a throttle is final until the text
 * changes.
 */
export function useLabelSuggestions<K extends SuggestionKind>(kind: K, q: string) {
  const typed = q.trim();
  const debounced = useDebouncedValue(typed, DEBOUNCE_MS);
  const enabled = searchable(typed) && searchable(debounced);
  const query = useQuery({
    queryKey: ['transaction-suggestions', kind, debounced],
    queryFn: async ({ signal }) =>
      unwrap(
        await suggestTransactionLabels({ query: { q: debounced, kind }, signal }),
        problemError,
      ),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
  });

  const items = enabled
    ? (query.data?.items ?? []).filter((item): item is SuggestionOfKind<K> => item.kind === kind)
    : [];

  return {
    failed: enabled && query.isError,
    items,
    /** Nothing to show yet for the first answer. */
    loading: enabled && query.isPending,
    /** The items answer the text now typed, not an earlier one. */
    settled: enabled && !query.isPlaceholderData && !query.isPending && typed === debounced,
  };
}
