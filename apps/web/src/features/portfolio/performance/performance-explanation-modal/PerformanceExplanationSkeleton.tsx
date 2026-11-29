import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import explanation from '@/features/portfolio/explanation/Explanation.module.css';
import { ExplanationFigure } from '@/features/portfolio/explanation/ExplanationFigure';
import {
  figureLabelKeys,
  methodSentenceKeys,
  type FigureKey,
} from '@/features/portfolio/performance/performanceFigures';
import styles from './PerformanceExplanationModal.module.css';
import skeletonStyles from './PerformanceExplanationSkeleton.module.css';

/** Mirrors PerformanceExplanationModal element for element while its figure loads. */
export function PerformanceExplanationSkeleton({
  figure,
  onClose,
}: {
  figure: FigureKey;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal intent="detail" close={onClose} title={t(figureLabelKeys[figure])}>
      <div aria-busy="true" className={explanation.content} data-testid="explanation-skeleton">
        <SkeletonStatus>{t('portfolio.performance.monthExplanation.loading')}</SkeletonStatus>
        <ExplanationFigure
          meta={
            <>
              <SkeletonBlock className={skeletonStyles.meta} />
              <SkeletonBlock className={skeletonStyles.meta} />
            </>
          }
          value={<SkeletonBlock className={skeletonStyles.value} />}
        />
        <section className={explanation.block}>
          <h3>{t('portfolio.performance.modal.calculation')}</h3>
          <p>
            {t('portfolio.performance.modal.method', { method: t(methodSentenceKeys[figure]) })}
          </p>
          <p className={styles.formula}>
            <SkeletonBlock className={skeletonStyles.line} />
          </p>
        </section>
        <details className={explanation.sources} inert>
          <summary>{t('portfolio.performance.modal.detail')}</summary>
          <div className={styles.entries} />
        </details>
        <SkeletonBlock className={skeletonStyles.line} />
        <p className={explanation.footnote}>
          <SkeletonBlock className={skeletonStyles.line} />
        </p>
      </div>
    </Modal>
  );
}
