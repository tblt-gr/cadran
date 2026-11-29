import { useEffect } from 'react';
import { useGoalSelection } from './goalSelectionContext';

/** Puts these goals in the selection scope for as long as they are displayed. */
export function VisibleGoals({ source, ids }: { source: string; ids: readonly string[] }) {
  const register = useGoalSelection()?.register;
  // The caller builds a new array on every render; its content is what matters.
  const key = ids.join();
  useEffect(() => {
    register?.(source, key === '' ? [] : key.split(','));
    return () => register?.(source, []);
  }, [register, source, key]);
  return null;
}
