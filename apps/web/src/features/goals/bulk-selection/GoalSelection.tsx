import type { GoalSummary } from '@cadran/api-client';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { BulkGoalLifecycleDialog } from './BulkGoalLifecycleDialog';
import type { GoalBulkAction } from './BulkGoalLifecycleForm';
import { GoalSelectionContext } from './goalSelectionContext';
import { GoalSelectionToggle, GoalSelectionToolbar } from './GoalSelectionControls';
import styles from './GoalSelection.module.css';

/** Selection lives for exactly one panel period; no hidden cross-page selection survives. */
export function GoalSelection({
  children,
  goals,
  ready,
  month,
  year,
  standalone = false,
  fallbackFocus,
}: {
  children: ReactNode;
  goals: GoalSummary[] | undefined;
  ready: boolean;
  month: string;
  year: number;
  standalone?: boolean;
  fallbackFocus: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [action, setAction] = useState<GoalBulkAction | null>(null);
  const focusAfterSave = useRef(false);
  const [sources, setSources] = useState<ReadonlyMap<string, readonly string[]>>(new Map());
  // A source is emptied rather than removed, so that it keeps its place in the display order.
  const register = useCallback(
    (source: string, ids: readonly string[]) =>
      setSources((current) => new Map(current).set(source, ids)),
    [],
  );
  const known = new Set(goals?.map((goal) => goal.id));
  const ids = Array.from(new Set(Array.from(sources.values()).flat()))
    .filter((id) => known.has(id))
    .slice(0, 100);
  // A goal that left the screen is deselected at once: a bulk action never reaches it.
  const shown = new Set(ids);
  if (Array.from(selected).some((id) => !shown.has(id))) {
    setSelected(new Set(Array.from(selected).filter((id) => shown.has(id))));
  }
  useEffect(() => {
    if (action !== null || !focusAfterSave.current) return;
    focusAfterSave.current = false;
    // The nested modal must have committed its cleanup before the drawer can receive focus.
    const frame = window.requestAnimationFrame(() => {
      const pen = root.current?.querySelector<HTMLButtonElement>('button[aria-pressed]');
      const target = pen ?? fallbackFocus.current;
      if (target?.isConnected) target.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [action, fallbackFocus]);
  const clear = () => setSelected(new Set());
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < 100) next.add(id);
      return next;
    });
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
  return (
    <GoalSelectionContext.Provider
      value={{
        active,
        selected,
        register,
        toggle,
        ready,
        allSelected,
        someSelected: ids.some((id) => selected.has(id)),
        toggleActive: () => {
          setActive(!active);
          clear();
        },
        toggleAll: () => {
          setSelected(
            ids.length > 0 && ids.every((id) => selected.has(id)) ? new Set() : new Set(ids),
          );
        },
        stop: () => setAction('stop'),
        remove: () => setAction('delete'),
      }}
    >
      <div className={styles.selection} ref={root}>
        {standalone ? (
          <>
            <div className={styles.sectionHead}>
              <h3>{t('goals.panel.yearlySection')}</h3>
              <GoalSelectionToggle />
            </div>
            <GoalSelectionToolbar />
          </>
        ) : null}
        {children}
      </div>
      {action ? (
        <BulkGoalLifecycleDialog
          action={action}
          close={() => setAction(null)}
          goals={(goals ?? []).filter((goal) => selected.has(goal.id) && shown.has(goal.id))}
          month={month}
          year={year}
          onSaved={() => {
            focusAfterSave.current = true;
            setAction(null);
            clear();
            setActive(false);
          }}
        />
      ) : null}
    </GoalSelectionContext.Provider>
  );
}
