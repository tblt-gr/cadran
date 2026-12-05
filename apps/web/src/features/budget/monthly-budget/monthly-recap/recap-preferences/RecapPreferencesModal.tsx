import { unwrap, problemError } from '@/lib/apiRequest';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import {
  listCategories,
  type AnalyticAxes,
  type MonthlyRecapPreferences,
} from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { Tabs } from '@/components/ui/tabs/Tabs';
import { budgetErrorKind } from '@/features/budget/budgetError';
import { useSaveRecapPreferences } from '@/features/budget/monthly-budget/monthly-recap/useMonthlyRecap';
import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import styles from './RecapPreferencesModal.module.css';
import { ANALYTIC_AXES } from '@/features/categories/category-axes';

const CATEGORY_PAGE_SIZE = 100;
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
  const categories = useQuery({
    queryKey: ['categories', 'recap-preferences', representedCategoryIds],
    queryFn: async ({ signal }) => {
      const items = await fetchAllPages(
        async (page) =>
          unwrap(
            await listCategories({
              query: {
                includeArchived: representedCategoryIds !== null,
                page,
                pageSize: CATEGORY_PAGE_SIZE,
              },
              signal,
            }),
            problemError,
          ),
        { maxPages: 10 },
      );

      return representedCategoryIds === null
        ? items
        : items.filter((category) => representedCategoryIds.includes(category.id));
    },
  });
  const [categoryIds, setCategoryIds] = useState<string[]>(preferences.visibleCategoryIds);
  const [visibleAxes, setVisibleAxes] = useState<AnalyticAxes>(preferences.visibleAxes);
  const error = budgetErrorKind(save.error, save.isError);
  const stale = error === 'conflict';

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
                  {categories.isPending ? (
                    <div aria-busy="true" className={styles.options}>
                      <SkeletonStatus>
                        {t('budget.monthly.recap.preferences.loading')}
                      </SkeletonStatus>
                      {Array.from({ length: 6 }, (_, index) => (
                        <SkeletonBlock className={styles.skeletonOption} key={index} />
                      ))}
                    </div>
                  ) : categories.isError ? (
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
                  ) : categories.data?.length ? (
                    <div className={styles.options}>
                      {categories.data.map((category) => (
                        <label key={category.id}>
                          <input
                            checked={categoryIds.includes(category.id)}
                            disabled={
                              !categoryIds.includes(category.id) &&
                              categoryIds.length >= MAX_VISIBLE_CATEGORIES
                            }
                            onChange={() => toggle(categoryIds, category.id, setCategoryIds)}
                            type="checkbox"
                          />
                          {category.label}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p>{t('budget.monthly.recap.preferences.categoriesEmpty')}</p>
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
