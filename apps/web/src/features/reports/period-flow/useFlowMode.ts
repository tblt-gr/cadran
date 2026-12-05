import { useEffect, useState } from 'react';
import type { PeriodFlow } from '@cadran/api-client';

export type FlowMode = PeriodFlow['mode'];

const PARAM = 'flow';
const AVERAGE = 'average';

function readFlowMode(search: string): FlowMode {
  return new URLSearchParams(search).get(PARAM) === AVERAGE ? 'MONTHLY_AVERAGE' : 'TOTAL';
}

/** The card's own choice, kept in the URL (`?flow=average`) so a link or a reload keeps it. */
export function useFlowMode() {
  const [mode, setMode] = useState(() => readFlowMode(window.location.search));

  useEffect(() => {
    const sync = () => setMode(readFlowMode(window.location.search));
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const choose = (next: FlowMode) => {
    const url = new URL(window.location.href);
    if (next === 'MONTHLY_AVERAGE') url.searchParams.set(PARAM, AVERAGE);
    else url.searchParams.delete(PARAM);
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
    setMode(next);
  };

  return [mode, choose] as const;
}
