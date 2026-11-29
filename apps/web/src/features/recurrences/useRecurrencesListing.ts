import { recurrenceRequestError } from './recurrenceError';
import { unwrap } from '@/lib/apiRequest';
import { detectRecurrenceCandidates, listAccounts, listRecurrences } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchAllPages } from '@/lib/fetchAllPages';

/**
 * The recurrences screen's four read queries - detected candidates, active recurrences, the
 * archived ones (fetched only once the user asks to see them) and the accounts a new or
 * edited recurrence can name - plus the derived loading and error state the page renders from.
 */
export function useRecurrencesListing() {
  const [showArchived, setShowArchived] = useState(false);

  const candidates = useQuery({
    queryKey: ['recurrence-candidates'],
    queryFn: async ({ signal }) => {
      const result = await detectRecurrenceCandidates({ signal });
      return unwrap(result, recurrenceRequestError);
    },
  });
  const recurrences = useQuery({
    queryKey: ['recurrences', 'active'],
    queryFn: async ({ signal }) => {
      const result = await listRecurrences({
        query: { includeArchived: false, page: 1, pageSize: 100 },
        signal,
      });
      return unwrap(result, recurrenceRequestError);
    },
  });
  const archivedRecurrences = useQuery({
    enabled: showArchived,
    queryKey: ['recurrences', 'archived'],
    queryFn: async ({ signal }) => {
      const result = await listRecurrences({
        query: { includeArchived: true, page: 1, pageSize: 100 },
        signal,
      });
      const data = unwrap(result, recurrenceRequestError);
      return {
        ...data,
        items: data.items.filter((recurrence) => recurrence.archivedAt !== null),
      };
    },
  });
  const accounts = useQuery({
    queryKey: ['accounts', 'recurrences'],
    queryFn: ({ signal }) =>
      fetchAllPages(
        async (page) =>
          unwrap(
            await listAccounts({
              query: { includeArchived: false, includeClosed: false, page, pageSize: 100 },
              signal,
            }),
            recurrenceRequestError,
          ),
        { maxPages: 10 },
      ),
  });

  function refetchAll() {
    void candidates.refetch();
    void recurrences.refetch();
    void accounts.refetch();
  }

  return {
    accounts,
    active: recurrences.data?.items ?? [],
    archived: archivedRecurrences.data?.items ?? [],
    archivedRecurrences,
    candidates,
    hasError: candidates.isError || recurrences.isError || accounts.isError,
    loading: candidates.isPending || recurrences.isPending || accounts.isPending,
    recurrences,
    refetchAll,
    setShowArchived,
    showArchived,
  };
}
