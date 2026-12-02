import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { Tabs } from '@/components/ui/tabs/Tabs';
import type {
  Category,
  CategoryType,
  CreateCategoryRequest,
  UpdateCategoryRequest,
} from '@cadran/api-client';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { categoryIcon } from '@/features/categories/category-icons';
import { CategoryIdentityPreview } from '@/features/categories/category-identity-preview/CategoryIdentityPreview';
import type { CategoryErrorKind } from '@/features/categories/categoryError';
import { CategoryAppearanceTab } from './category-appearance-tab/CategoryAppearanceTab';
import { CategoryGeneralTab } from './category-general-tab/CategoryGeneralTab';
import styles from './CategoryForm.module.css';

type AnalyticAxis = CreateCategoryRequest['defaultAnalyticAxes'][number];

interface CategoryFormProps {
  category?: Category;
  pending: boolean;
  submitError: CategoryErrorKind | null;
  onCancel: () => void;
  onSubmit: (body: CreateCategoryRequest | UpdateCategoryRequest) => void;
}

export function CategoryForm({
  category,
  pending,
  submitError,
  onCancel: _onCancel,
  onSubmit,
}: CategoryFormProps) {
  const { t } = useTranslation();
  const [type, setType] = useState<CategoryType>(category?.type ?? 'EXPENSE');
  const [label, setLabel] = useState(category?.label ?? '');
  const [parentId, setParentId] = useState(category?.parentId ?? '');
  const [icon, setIcon] = useState(category?.icon ?? '');
  const [color, setColor] = useState(category?.color?.toUpperCase() ?? '');
  const [axes, setAxes] = useState<AnalyticAxis[]>(category?.defaultAnalyticAxes ?? []);
  const [budgetIncluded, setBudgetIncluded] = useState(category?.budgetIncluded ?? true);
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 0));
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(
      category &&
      (category.defaultAnalyticAxes.length || !category.budgetIncluded || category.sortOrder),
    ),
  );
  const [tab, setTab] = useState('general');
  const [showErrors, setShowErrors] = useState(false);

  const cleanLabel = label.trim();
  const parsedOrder = Number.parseInt(sortOrder, 10);
  const labelInvalid = cleanLabel.length < 1 || [...cleanLabel].length > 80;
  const orderInvalid = !/^\d{1,5}$/.test(sortOrder) || parsedOrder < 0 || parsedOrder > 32767;
  const colorInvalid = color !== '' && !canonicalCategoryColor(color);
  const iconInvalid = icon !== '' && !categoryIcon(icon);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // In the order the fields are shown, General tab first.
    const invalid = (
      [
        ['label', 'general', labelInvalid],
        ['order', 'general', orderInvalid],
        ['color', 'appearance', colorInvalid],
        ['icon', 'appearance', iconInvalid],
      ] as const
    ).find(([, , failed]) => failed);
    if (invalid) {
      const [field, fieldTab] = invalid;
      const form = event.currentTarget;
      // A field in a hidden tab or a closed disclosure only takes focus once it is on screen.
      flushSync(() => {
        setShowErrors(true);
        setTab(fieldTab);
        if (field === 'order') setAdvancedOpen(true);
      });
      form.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();
      return;
    }

    const common = {
      type,
      label: cleanLabel,
      icon: icon === '' ? null : icon,
      color: color === '' ? null : color.toUpperCase(),
      defaultAnalyticAxes: axes,
      budgetIncluded,
      sortOrder: parsedOrder,
    };

    onSubmit(
      category
        ? { ...common, version: category.version }
        : { ...common, parentId: parentId === '' ? null : parentId },
    );
  }

  return (
    <ModalForm
      className={styles.form}
      header={<CategoryIdentityPreview color={color} icon={icon} label={cleanLabel} />}
      noValidate
      onSubmit={submit}
    >
      {submitError ? (
        <p className="form-alert" role="alert">
          {t(`categories.errors.${submitError}`)}
        </p>
      ) : null}

      <Tabs
        activeId={tab}
        label={t('categories.form.tabs.label')}
        onActiveChange={setTab}
        tabs={[
          {
            id: 'general',
            label: t('categories.form.tabs.general'),
            content: (
              <CategoryGeneralTab
                advancedOpen={advancedOpen || (showErrors && orderInvalid)}
                axes={axes}
                budgetIncluded={budgetIncluded}
                category={category}
                label={label}
                labelInvalid={showErrors && labelInvalid}
                onAdvancedToggle={setAdvancedOpen}
                onAxesChange={setAxes}
                onBudgetIncludedChange={setBudgetIncluded}
                onLabelChange={setLabel}
                onParentChange={setParentId}
                onSortOrderChange={setSortOrder}
                onTypeChange={(next) => {
                  setType(next);
                  setParentId('');
                }}
                orderInvalid={showErrors && orderInvalid}
                parentId={parentId}
                sortOrder={sortOrder}
                type={type}
              />
            ),
          },
          {
            id: 'appearance',
            label: t('categories.form.tabs.appearance'),
            content: (
              <CategoryAppearanceTab
                category={category}
                color={color}
                colorInvalid={showErrors && colorInvalid}
                icon={icon}
                iconInvalid={showErrors && iconInvalid}
                onColorChange={setColor}
                onIconChange={setIcon}
              />
            ),
          },
        ]}
      />
      <ModalActions>
        <button className="primary-action" disabled={pending} type="submit">
          {t(pending ? 'categories.form.saving' : 'categories.form.save')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}
