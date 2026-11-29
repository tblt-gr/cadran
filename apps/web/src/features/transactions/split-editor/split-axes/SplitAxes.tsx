import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Disclosure } from '@/components/ui/disclosure/Disclosure';
import styles from './SplitAxes.module.css';
import { ANALYTIC_AXES, toggleAxis, type AnalyticAxis } from '@/features/categories/category-axes';

interface SplitAxesProps {
  /** `null` inherits `defaultAxes`; an explicit array, even empty, overrides them. */
  axes: AnalyticAxis[] | null;
  /** Defaults of the row's category, `null` while they are not known. */
  defaultAxes: AnalyticAxis[] | null;
  /** Smaller summary for a split row; the simple form uses the regular size like its other disclosures. */
  compact?: boolean;
  index?: number;
  /** Accessible name of the checkbox group; defaults to the split row it belongs to. */
  legend?: string;
  onChange: (axes: AnalyticAxis[] | null) => void;
}

/**
 * The analytic axes of one split row. Most rows keep the defaults of their
 * category, so the checkboxes stay folded behind a summary of what applies.
 */
export function SplitAxes({
  axes,
  compact = true,
  defaultAxes,
  index = 0,
  legend,
  onChange,
}: SplitAxesProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const inherited = axes === null;
  const effective = axes ?? defaultAxes;
  const names =
    effective === null
      ? null
      : effective.length === 0
        ? t('transactions.split.axesNone')
        : ANALYTIC_AXES.filter((axis) => effective.includes(axis))
            .map((axis) => t(`categories.axes.${axis}`))
            .join(', ');
  const summary = inherited
    ? names === null
      ? t('transactions.split.axesInheritedUnknown')
      : t('transactions.split.axesInherited', { axes: names })
    : names;

  function toggle(axis: AnalyticAxis) {
    onChange(toggleAxis(effective ?? [], axis));
  }

  return (
    <Disclosure
      compact={compact}
      meta={summary}
      onToggle={setOpen}
      open={open}
      title={t('transactions.split.axesTitle')}
    >
      <fieldset className={styles.axes}>
        <legend className="sr-only">
          {legend ?? t('transactions.split.axesRow', { row: index + 1 })}
        </legend>
        {ANALYTIC_AXES.map((axis) => (
          <label key={axis}>
            <input
              checked={(effective ?? []).includes(axis)}
              onChange={() => toggle(axis)}
              type="checkbox"
            />
            <span>{t(`categories.axes.${axis}`)}</span>
          </label>
        ))}
      </fieldset>
      {inherited ? null : (
        <button className={styles.reset} onClick={() => onChange(null)} type="button">
          {t('transactions.split.axesReset')}
        </button>
      )}
    </Disclosure>
  );
}
