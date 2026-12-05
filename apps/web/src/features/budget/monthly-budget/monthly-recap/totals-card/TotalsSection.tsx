import { useState, type ReactNode } from 'react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { Disclosure } from '@/components/ui/disclosure/Disclosure';
import { GoalColumnHead } from '@/features/goals/goal-mark/GoalMark';
import styles from './TotalsCard.module.css';

/** One foldable group of the flow summary; open by default, folded on a phone, its goal column head in the summary while it is open. */
export function TotalsSection({
  children,
  goalHead,
  pinned = false,
  title,
}: {
  children: ReactNode;
  goalHead: boolean;
  /** Each row ends with a pin toggle, which shifts the goal column. */
  pinned?: boolean;
  title: string;
}) {
  const phone = useMediaQuery('(max-width: 47.999rem)');
  const [open, setOpen] = useState(!phone);
  return (
    <div className={styles.section}>
      <Disclosure
        compact
        meta={
          goalHead && open ? (
            <span className={pinned ? styles.headPinSpace : undefined}>
              <GoalColumnHead />
            </span>
          ) : undefined
        }
        onToggle={setOpen}
        open={open}
        spread
        title={title}
      >
        <ul className={styles.rows}>{children}</ul>
      </Disclosure>
    </div>
  );
}
