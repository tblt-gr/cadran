import { QueryState } from '@/components/ui/query-state/QueryState';
import type { ReactNode } from 'react';

export function InstrumentState({
  title,
  error = false,
  onRetry,
  children,
}: {
  title: string;
  error?: boolean;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  return (
    <QueryState
      kind={error ? 'error' : 'empty'}
      title={title}
      onRetry={onRetry}
      action={error ? undefined : children}
      headingLevel={3}
    />
  );
}
