import { useId, type ReactNode } from 'react';
import {
  GoalSelectionToggle,
  GoalSelectionToolbar,
} from '@/features/goals/bulk-selection/GoalSelectionControls';
import { VisibleGoals } from '@/features/goals/bulk-selection/VisibleGoals';
import styles from './GoalPanel.module.css';

/** A titled list of goal rows. */
export function GoalPanelSection({
  title,
  goalIds,
  children,
}: {
  title: string;
  /** The goals of the rows, empty while they load. */
  goalIds: readonly string[];
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <div className={styles.sectionHead}>
        <h3 id={titleId}>{title}</h3>
        <GoalSelectionToggle />
      </div>
      <GoalSelectionToolbar />
      <VisibleGoals ids={goalIds} source={titleId} />
      <ul className={styles.rows}>{children}</ul>
    </section>
  );
}
