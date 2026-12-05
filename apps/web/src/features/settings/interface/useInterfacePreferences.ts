import { unwrap } from '@/lib/apiRequest';
import {
  readInterfacePreferences,
  saveInterfacePreferences,
  type InterfacePreferences,
} from '@cadran/api-client';
import {
  queryOptions,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { invalidateUpcomingReads } from '@/lib/queryInvalidation';
import { InterfacePreferencesError, interfacePreferencesError } from './interfacePreferencesError';

export const INTERFACE_PREFERENCES_SAVE_KEY = ['interface-preferences', 'save'] as const;

export const interfacePreferencesQueryOptions = queryOptions<InterfacePreferences>({
  queryKey: ['interface-preferences'],
  queryFn: async ({ signal }) => {
    const result = await readInterfacePreferences({ signal });
    return unwrap(result, interfacePreferencesError);
  },
});

type Choices = Omit<InterfacePreferences, 'version'>;

/** What a change sets. A function when it depends on the document it is applied to. */
export type InterfacePreferencesPatch =
  Partial<Choices> | ((current: InterfacePreferences) => Partial<Choices>);

function applied(current: InterfacePreferences, patch: InterfacePreferencesPatch) {
  return { ...current, ...(typeof patch === 'function' ? patch(current) : patch) };
}

/**
 * The one write path of the interface preferences. It sends the whole document: the cached one
 * with the change applied. One scope runs concurrent changes one after the other, each on the
 * version the previous one left. A change made elsewhere (409) is read once more and the same
 * change applied on top; only a second refusal reaches the caller.
 */
function interfacePreferencesMutation(queryClient: QueryClient) {
  const { queryKey } = interfacePreferencesQueryOptions;
  const put = async (current: InterfacePreferences, patch: InterfacePreferencesPatch) => {
    const result = await withCsrfRetry(() =>
      saveInterfacePreferences({ body: applied(current, patch) }),
    );
    return unwrap(result, interfacePreferencesError);
  };

  return {
    mutationKey: INTERFACE_PREFERENCES_SAVE_KEY,
    scope: { id: 'interface-preferences' },
    mutationFn: async (patch: InterfacePreferencesPatch) => {
      try {
        return await put(
          await queryClient.ensureQueryData(interfacePreferencesQueryOptions),
          patch,
        );
      } catch (error) {
        if (!(error instanceof InterfacePreferencesError && error.status === 409)) throw error;
        await queryClient.cancelQueries({ queryKey });
        return put(
          await queryClient.fetchQuery({ ...interfacePreferencesQueryOptions, staleTime: 0 }),
          patch,
        );
      }
    },
    onMutate: () => ({
      includeUpcoming: queryClient.getQueryData(queryKey)?.includeUpcoming,
    }),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async (
      data: InterfacePreferences,
      _patch: InterfacePreferencesPatch,
      before: { includeUpcoming: boolean | undefined } | undefined,
    ) => {
      // A read still in flight started before this write: it must not overwrite it.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, data);
      if (before?.includeUpcoming !== data.includeUpcoming) {
        await invalidateUpcomingReads(queryClient);
      }
    },
  };
}

/** The workspace's interface preferences, identical on every device. */
export function useInterfacePreferences() {
  return useQuery(interfacePreferencesQueryOptions);
}

export function useUpdateInterfacePreferences() {
  return useMutation(interfacePreferencesMutation(useQueryClient()));
}

/** The preferences with the changes still being saved applied: what a control shows meanwhile. */
export function useShownInterfacePreferences(): InterfacePreferences | undefined {
  const { data } = useInterfacePreferences();
  const pending = useMutationState({
    filters: { mutationKey: INTERFACE_PREFERENCES_SAVE_KEY, status: 'pending' },
    select: (mutation) => mutation.state.variables as InterfacePreferencesPatch,
  });

  return data === undefined ? undefined : pending.reduce(applied, data);
}

/** The same write path for code that runs outside a component. */
export function updateInterfacePreferences(
  queryClient: QueryClient,
  patch: InterfacePreferencesPatch,
): Promise<InterfacePreferences> {
  return queryClient
    .getMutationCache()
    .build(queryClient, interfacePreferencesMutation(queryClient))
    .execute(patch);
}
