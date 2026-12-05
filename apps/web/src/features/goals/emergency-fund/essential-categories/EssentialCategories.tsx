import { useTranslation } from 'react-i18next';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { CategoryTreeSelect } from '@/features/categories/category-tree-select/CategoryTreeSelect';
import { categoryTreeOptions } from '@/features/categories/category-tree-select/categoryTreeOptions';
import { useCategoryIdentities } from '@/features/categories/useCategoryIdentities';
import {
  MAX_ESSENTIAL_CATEGORIES,
  type PolicyDraft,
} from '@/features/goals/emergency-fund/emergencyFundPolicyFields';
import styles from './EssentialCategories.module.css';

interface EssentialCategoriesProps {
  categories: PolicyDraft['categories'];
  invalid: boolean;
  onChange: (categories: PolicyDraft['categories']) => void;
}

/** The expense categories counted as essential, picked from the category tree. */
export function EssentialCategories({ categories, invalid, onChange }: EssentialCategoriesProps) {
  const { t } = useTranslation();
  const identities = useCategoryIdentities();
  const selected = categories.map((category) => category.id);
  const full = selected.length >= MAX_ESSENTIAL_CATEGORIES;
  // A chosen category stays listed whatever became of it, so it can always be unchecked.
  const options = identities.data
    ? categoryTreeOptions(
        identities.data,
        (category) =>
          selected.includes(category.id) ||
          (category.type === 'EXPENSE' && category.budgetIncluded && category.archivedAt === null),
      )
    : null;

  const toggle = (id: string) =>
    onChange(
      selected.includes(id)
        ? categories.filter((entry) => entry.id !== id)
        : [...categories, { id, label: identities.data?.get(id)?.label ?? id, archived: false }],
    );

  return (
    <div className={styles.categories}>
      {identities.isError ? (
        <div role="alert">
          <p>{t('goals.emergencyFund.categoriesError')}</p>
          <button
            className="secondary-action"
            onClick={() => void identities.refetch()}
            type="button"
          >
            {t('foundation.retry')}
          </button>
        </div>
      ) : (
        <div aria-busy={identities.isPending || undefined}>
          {identities.isPending ? (
            <SkeletonStatus>{t('goals.emergencyFund.categoriesLoading')}</SkeletonStatus>
          ) : null}
          <CategoryTreeSelect
            emptyLabel={t('goals.emergencyFund.categoriesEmpty')}
            full={full}
            legend={t('goals.emergencyFund.chosenCategories')}
            onToggle={toggle}
            options={options}
            selected={selected}
          />
        </div>
      )}
      {invalid ? (
        <p className={styles.error} role="alert">
          {t('goals.emergencyFund.validation.categories')}
        </p>
      ) : null}
      {full ? <p className={styles.hint}>{t('goals.emergencyFund.categoryLimit')}</p> : null}
      <p className={styles.hint}>{t('goals.emergencyFund.descendantsHint')}</p>
    </div>
  );
}
