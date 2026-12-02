import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import { FormSection } from '@/components/ui/form-layout/FormSection';
import type { Category, CategoryType, CreateCategoryRequest } from '@cadran/api-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { toggleAxis } from '@/features/categories/category-axes';
import { CategoryAxesField } from '@/features/categories/category-form/category-axes-field/CategoryAxesField';
import { ParentCategoryField } from '@/features/categories/category-form/parent-category-field/ParentCategoryField';
import styles from './CategoryGeneralTab.module.css';

type AnalyticAxis = CreateCategoryRequest['defaultAnalyticAxes'][number];

interface CategoryGeneralTabProps {
  advancedOpen: boolean;
  axes: AnalyticAxis[];
  budgetIncluded: boolean;
  /** Absent when creating; the parent is chosen only then. */
  category?: Category;
  label: string;
  labelInvalid: boolean;
  onAdvancedToggle: (open: boolean) => void;
  onAxesChange: (axes: AnalyticAxis[]) => void;
  onBudgetIncludedChange: (included: boolean) => void;
  onLabelChange: (label: string) => void;
  onParentChange: (parentId: string) => void;
  onSortOrderChange: (sortOrder: string) => void;
  onTypeChange: (type: CategoryType) => void;
  orderInvalid: boolean;
  parentId: string;
  sortOrder: string;
  type: CategoryType;
}

/** Identity and accounting settings. The `*Invalid` flags are set once a submit was refused. */
export function CategoryGeneralTab({
  advancedOpen,
  axes,
  budgetIncluded,
  category,
  label,
  labelInvalid,
  onAdvancedToggle,
  onAxesChange,
  onBudgetIncludedChange,
  onLabelChange,
  onParentChange,
  onSortOrderChange,
  onTypeChange,
  orderInvalid,
  parentId,
  sortOrder,
  type,
}: CategoryGeneralTabProps) {
  const { t } = useTranslation();
  const errorId = useId();

  return (
    <FormGrid>
      <label>
        <span>{t('categories.fields.type')}</span>
        <select
          aria-describedby={category && !category.typeEditable ? 'category-type-reason' : undefined}
          aria-label={t('categories.fields.type')}
          disabled={category ? !category.typeEditable : false}
          onChange={(event) => onTypeChange(event.target.value as CategoryType)}
          value={type}
        >
          <option value="EXPENSE">{t('categories.types.EXPENSE')}</option>
          <option value="INCOME">{t('categories.types.INCOME')}</option>
        </select>
        {category && !category.typeEditable ? (
          <small id="category-type-reason">
            {t(`categories.form.typeReasons.${category.typeEditReason ?? 'USED'}`)}
          </small>
        ) : null}
      </label>

      <label>
        <span>{t('categories.fields.label')}</span>
        <input
          aria-describedby={labelInvalid ? `${errorId}-label` : undefined}
          aria-invalid={labelInvalid ? true : undefined}
          autoComplete="off"
          data-autofocus
          data-field="label"
          maxLength={80}
          onChange={(event) => onLabelChange(event.target.value)}
          required
          value={label}
        />
        {labelInvalid ? (
          <small id={`${errorId}-label`}>{t('categories.validation.label')}</small>
        ) : null}
      </label>

      {!category ? (
        <ParentCategoryField key={type} onChange={onParentChange} type={type} value={parentId} />
      ) : null}

      <FormSection
        title={t('transactions.form.advanced')}
        open={advancedOpen}
        onToggle={onAdvancedToggle}
      >
        <label>
          <span>{t('categories.fields.order')}</span>
          <input
            aria-describedby={orderInvalid ? `${errorId}-order` : undefined}
            aria-invalid={orderInvalid ? true : undefined}
            data-field="order"
            inputMode="numeric"
            onChange={(event) => onSortOrderChange(event.target.value)}
            value={sortOrder}
          />
          {orderInvalid ? (
            <small id={`${errorId}-order`}>{t('categories.validation.order')}</small>
          ) : null}
        </label>
        <div className={styles.axes} data-span="full">
          <CategoryAxesField
            onToggle={(axis) => onAxesChange(toggleAxis(axes, axis))}
            value={axes}
          />

          <label className={styles.check}>
            <input
              checked={budgetIncluded}
              onChange={(event) => onBudgetIncludedChange(event.target.checked)}
              type="checkbox"
            />
            <span>{t('categories.fields.budgetIncluded')}</span>
          </label>
        </div>
      </FormSection>
    </FormGrid>
  );
}
