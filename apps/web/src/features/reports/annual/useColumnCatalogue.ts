import { unwrap, problemError } from '@/lib/apiRequest';
import { listAccounts, listCategories } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { orderGroupsDepthFirst } from '@/features/account-groups/groupPaths';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { listAllAccountGroups } from '@/features/account-groups/listAllAccountGroups';

const PAGE_SIZE = 50;
/** 1,000 entries of each kind. */
const MAX_PAGES = 20;

export interface CatalogueEntry {
  id: string;
  label: string;
  /** Where an account is held; shown under its label, as in the report headers. */
  institution?: string | null;
  /** Immediate parent of a sub-group, shown beside its name. */
  parentLabel?: string | null;
  /** Full path of a group, the accessible name of its option. */
  path?: string;
  /** Hierarchy and colour of a category, kept so the picker can draw the category tree. */
  category?: CategoryMeta;
}

interface CategoryMeta {
  parentId: string | null;
  sortOrder: number;
  /** Colour inherited from the nearest coloured ancestor, as the Transactions filter shows it. */
  effectiveColor: string | null;
  effectiveIcon?: string | null;
}

interface RawEntry {
  id: string;
  label: string;
  institution?: string | null;
  parentId?: string | null;
  sortOrder?: number;
  effectiveColor?: string | null;
  effectiveIcon?: string | null;
}

interface Page<T> {
  items: T[];
  total: number;
}

async function collect<T extends RawEntry>(
  fetchPage: (page: number) => Promise<{ data?: Page<T>; response?: Response }>,
  withHierarchy = false,
): Promise<CatalogueEntry[]> {
  const items = await fetchAllPages<T>(
    async (page) => unwrap(await fetchPage(page), problemError),
    { maxPages: MAX_PAGES },
  );

  return items.map(({ id, institution, label, parentId, sortOrder, ...mark }) => ({
    id,
    label,
    ...(institution ? { institution } : {}),
    ...(withHierarchy
      ? {
          category: {
            parentId: parentId ?? null,
            sortOrder: sortOrder ?? 0,
            effectiveColor: mark.effectiveColor ?? null,
            effectiveIcon: mark.effectiveIcon ?? null,
          },
        }
      : {}),
  }));
}

/** Every category, group and account of the workspace, archived or not, that a column can point at. */
export function useColumnCatalogue(enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: ['annual-report-catalogue'],
    queryFn: async () => {
      const [categories, groups, accounts] = await Promise.all([
        collect(
          (page) =>
            listCategories({
              query: { includeArchived: true, page, pageSize: PAGE_SIZE },
            }),
          true,
        ),
        listAllAccountGroups(true).then((groups): CatalogueEntry[] =>
          orderGroupsDepthFirst(groups).map(({ group, parentLabel, path }) => ({
            id: group.id,
            label: group.label,
            parentLabel,
            path,
          })),
        ),
        collect((page) =>
          listAccounts({
            query: { includeArchived: true, includeClosed: true, page, pageSize: PAGE_SIZE },
          }),
        ),
      ]);

      return { categories, groups, accounts };
    },
  });
}
