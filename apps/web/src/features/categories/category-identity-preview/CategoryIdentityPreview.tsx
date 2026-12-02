import { useTranslation } from 'react-i18next';
import { TitledBox } from '@/components/ui/titled-box/TitledBox';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { categoryIcon } from '@/features/categories/category-icons';
import { CategoryIdentity } from '@/features/categories/category-identity/CategoryIdentity';

interface CategoryIdentityPreviewProps {
  color: string;
  icon: string;
  label: string;
}

export function CategoryIdentityPreview({ color, icon, label }: CategoryIdentityPreviewProps) {
  const { t } = useTranslation();
  const artwork = categoryIcon(icon);
  const colorLabel =
    canonicalCategoryColor(color) ??
    t(color ? 'categories.identity.invalidColor' : 'categories.identity.noColor');
  const iconLabel = artwork
    ? t(`categories.identity.icons.${artwork.key}`)
    : t(icon ? 'categories.identity.unknownPreview' : 'categories.identity.noIcon');

  return (
    <TitledBox title={t('categories.identity.preview')}>
      <div aria-label={t('categories.identity.preview')} role="status">
        <CategoryIdentity
          color={color}
          icon={icon}
          label={label || t('categories.identity.emptyLabel')}
        />
        <span className="sr-only">
          {colorLabel} · {iconLabel}
        </span>
      </div>
    </TitledBox>
  );
}
