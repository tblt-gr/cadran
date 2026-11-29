import { workspaceToday } from '@/lib/workspaceTime';
import { useWorkspaceTimeZone } from './useWorkspaceTimeZone';

/**
 * The only business day of the interface: today in the workspace time zone, never the browser's.
 * Read on every render without a timer, so the next render after midnight moves to the new day.
 */
export function useWorkspaceToday(): string {
  return workspaceToday(new Date(), useWorkspaceTimeZone());
}
