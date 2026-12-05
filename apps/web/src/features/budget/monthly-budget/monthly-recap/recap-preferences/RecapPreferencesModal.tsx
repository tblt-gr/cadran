import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import type { AnalyticAxes, MonthlyRecapPreferences } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { Tabs } from '@/components/ui/tabs/Tabs';
import { budgetErrorKind } from '@/features/budget/budgetError';
import { useSaveRecapPreferences } from '@/features/budget/monthly-budget/monthly-recap/useMonthlyRecap';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import styles from './RecapPreferencesModal.module.css';
import { ANALYTIC_AXES } from '@/features/categories/category-axes';
import { CategoryTreeSelect } from '@/features/categories/category-tree-select/CategoryTreeSelect';
import { categoryTreeOptions } from '@/features/categories/category-tree-select/categoryTreeOptions';
import { useCategoryIdentities } from '@/features/categories/useCategoryIdentities';

const MAX_VISIBLE_CATEGORIES = 100;

interface RecapPreferencesModalProps {
  close: () => void;
  onReload: () => void;
  preferences: MonthlyRecapPreferences;
  /** The categories of the month on screen; `null` outside a month lists every active one. */
  representedCategoryIds: string[] | null;
}

export function RecapPreferencesModal({
  close,
  onReload,
  preferences,
  representedCategoryIds,
}: RecapPreferencesModalProps) {
  const { t } = useTranslation();
  const save = useSaveRecapPreferences();
  const categories = useCategoryIdentities();
  const [categoryIds, setCategoryIds] = useState<string[]>(preferences.visibleCategoryIds);
  const [visibleAxes, setVisibleAxes] = useState<AnalyticAxes>(preferences.visibleAxes);
  const error = budgetErrorKind(save.error, save.isError);
  const stale = error === 'conflict';

  // The month's categories, or every active one; a saved archived choice stays removable.
  const options = categories.data
    ? categoryTreeOptions(
        categories.data,
        (category) =>
          (representedCategoryIds === null
            ? category.archivedAt === null
            : representedCategoryIds.includes(category.id)) ||
          (category.archivedAt !== null && preferences.visibleCategoryIds.includes(category.id)),
      )
    : null;

  function reloadAfterStale() {
    save.reset();
    onReload();
  }

  function toggle(values: string[], value: string, update: (next: string[]) => void) {
    update(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    save.mutate(
      { visibleCategoryIds: categoryIds, visibleAxes, version: preferences.version },
      { onSuccess: close },
    );
  }
  return (
    <Modal close={close} intent="settings" title={t('budget.monthly.recap.preferences.title')}>
      <ModalForm className={styles.form} onSubmit={submit}>
        {stale ? (
          <div className={styles.alert} role="alert">
            <p>{t('budget.monthly.recap.preferences.stale')}</p>
            <button className="secondary-action" onClick={reloadAfterStale} type="button">
              {t('budget.monthly.recap.preferences.reload')}
            </button>
          </div>
        ) : null}
        {error && !stale ? (
          <p className={styles.alert} role="alert">
            {t(`budget.errors.${error}`)}
          </p>
        ) : null}
        <Tabs
          label={t('budget.monthly.recap.preferences.title')}
          tabs={[
            {
              id: 'categories',
              label: t('budget.monthly.recap.preferences.categories'),
              content: (
                <fieldset disabled={categories.isPending || save.isPending}>
                  {categories.isError ? (
                    <div className={styles.alert} role="alert">
                      <p>{t('budget.monthly.recap.preferences.categoriesError')}</p>
                      <button
                        className="secondary-action"
                        onClick={() => void categories.refetch()}
                        type="button"
                      >
                        {t('foundation.retry')}
                      </button>
                    </div>
                  ) : (
                    <div aria-busy={categories.isPending || undefined}>
                      {categories.isPending ? (
                        <SkeletonStatus>
                          {t('budget.monthly.recap.preferences.loading')}
                        </SkeletonStatus>
                      ) : null}
                      <CategoryTreeSelect
                        emptyLabel={t('budget.monthly.recap.preferences.categoriesEmpty')}
                        full={categoryIds.length >= MAX_VISIBLE_CATEGORIES}
                        legend={t('budget.monthly.recap.preferences.categories')}
                        onToggle={(id) => toggle(categoryIds, id, setCategoryIds)}
                        options={options}
                        selected={categoryIds}
                      />
                    </div>
                  )}
                </fieldset>
              ),
            },
            {
              id: 'axes',
              label: t('budget.monthly.recap.preferences.axes'),
              content: (
                <fieldset disabled={save.isPending}>
                  <div className={styles.options}>
                    {ANALYTIC_AXES.map((axis) => (
                      <label key={axis}>
                        <input
                          checked={visibleAxes.includes(axis)}
                          onChange={() =>
                            toggle(visibleAxes, axis, (next) =>
                              setVisibleAxes(next as AnalyticAxes),
                            )
                          }
                          type="checkbox"
                        />
                        {t(`budget.monthly.axes.${axis}`)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ),
            },
          ]}
        />
        <p className={styles.hint}>{t('budget.monthly.recap.preferences.emptyHint')}</p>
        <ModalActions>
          <button className="secondary-action" onClick={close} type="button">
            {t('actions.cancel')}
          </button>
          <button
            className="primary-action"
            disabled={save.isPending || categories.isPending || stale}
            type="submit"
          >
            {t(
              save.isPending
                ? 'budget.monthly.recap.preferences.saving'
                : 'budget.monthly.recap.preferences.save',
            )}
          </button>
        </ModalActions>
      </ModalForm>
    </Modal>
  );
}
