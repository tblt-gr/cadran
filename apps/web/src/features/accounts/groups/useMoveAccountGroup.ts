import { unwrap } from '@/lib/apiRequest';
import { moveAccountGroup, type AccountGroup, type AccountGroupMove } from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateGroupReads } from '@/lib/queryInvalidation';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { groupRequestError } from '@/features/accounts/groups/groupError';

export interface GroupMove {
  group: AccountGroup;
  beforeGroupId: string | null;
  /** The active sibling order the tree displayed, moved group included. */
  expectedSiblingIds: string[];
}

/**
 * Saves one reorder step. Nothing is optimistic: the tree keeps the last saved order until the
 * refetch after the write, so a refused move leaves it intact.
 */
export function useMoveAccountGroup(
  onMoved: (group: AccountGroup, move: AccountGroupMove) => void,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ group, beforeGroupId, expectedSiblingIds }: GroupMove) => {
      const result = await withCsrfRetry(() =>
        moveAccountGroup({
          path: { id: group.id },
          body: { beforeGroupId, expectedSiblingIds },
        }),
      );
      return unwrap(result, groupRequestError);
    },
    onSuccess: async (moved, variables) => {
      await invalidateGroupReads(queryClient);
      onMoved(variables.group, moved);
    },
  });
}
