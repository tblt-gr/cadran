import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { TitledBox } from '@/components/ui/titled-box/TitledBox';
import { ANALYTIC_AXES, type AnalyticAxis } from '@/features/categories/category-axes';
import styles from './CategoryAxesField.module.css';

/** Each pair of the ordered list answers one question, independently of the two others. */
const AXIS_GROUPS = (['need', 'regularity', 'usage'] as const).map((id, index) => ({
  id,
  axes: ANALYTIC_AXES.slice(index * 2, index * 2 + 2),
}));

interface CategoryAxesFieldProps {
  value: readonly AnalyticAxis[];
  onToggle: (axis: AnalyticAxis) => void;
  /** Defaults to the category wording; the hint is shown only with the default legend. */
  legend?: string;
}

export function CategoryAxesField({ legend, onToggle, value }: CategoryAxesFieldProps) {
  const { t } = useTranslation();
  const hintId = useId();
  const hinted = legend === undefined;

  return (
    <TitledBox
      aria-describedby={hinted ? hintId : undefined}
      className={styles.axes}
      title={legend ?? t('categories.fields.axes')}
    >
      {hinted ? (
        <p className={styles.hint} id={hintId}>
          {t('categories.fields.axesHint')}
        </p>
      ) : null}
      {AXIS_GROUPS.map((group) => (
        <div className={styles.group} key={group.id}>
          <p className={styles.groupTitle}>{t(`categories.axisGroups.${group.id}`)}</p>
          {group.axes.map((axis) => (
            <label key={axis}>
              <input
                checked={value.includes(axis)}
                onChange={() => onToggle(axis)}
                type="checkbox"
              />
              <span>{t(`categories.axes.${axis}`)}</span>
            </label>
          ))}
        </div>
      ))}
    </TitledBox>
  );
}
