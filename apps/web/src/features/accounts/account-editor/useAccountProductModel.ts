import { unwrap, problemError } from '@/lib/apiRequest';
import { readProductModel, type ProductModel } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

export interface AccountProductModelQuery {
  template: ProductModel | null;
  isPending: boolean;
  isError: boolean;
}

/**
 * The workspace template an existing account follows.
 *
 * An account with no template resolves immediately to none. When the
 * template cannot be read the reference stays null and the caller says so,
 * rather than letting the form offer a kind the API would refuse. Dated
 * periods stay on the model and are resolved by the rules endpoint; this
 * hook only needs the envelope (family, capabilities, valuation mode) to
 * lock the form.
 */
export function useAccountProductModel(id: string | null): AccountProductModelQuery {
  const model = useQuery({
    enabled: id !== null,
    queryKey: ['product-model', id],
    queryFn: async ({ signal }) => {
      const result = await readProductModel({
        path: { id: id as string },
        signal,
      });
      return unwrap(result, problemError);
    },
  });

  if (id === null) {
    return { template: null, isPending: false, isError: false };
  }

  return {
    template: model.data ?? null,
    isPending: model.isPending,
    isError: model.isError,
  };
}
