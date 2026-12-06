import { useEffect, useState } from 'react';
import type { FlowUnit } from './flowPresentation';

const PARAM = 'flowUnit';
const PERCENT = 'percent';

function readFlowUnit(search: string): FlowUnit {
  return new URLSearchParams(search).get(PARAM) === PERCENT ? 'PERCENT' : 'AMOUNT';
}

/** The unit of the node titles, kept in the URL (`?flowUnit=percent`) like the total or average choice. */
export function useFlowUnit() {
  const [unit, setUnit] = useState(() => readFlowUnit(window.location.search));

  useEffect(() => {
    const sync = () => setUnit(readFlowUnit(window.location.search));
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const choose = (next: FlowUnit) => {
    const url = new URL(window.location.href);
    if (next === 'PERCENT') url.searchParams.set(PARAM, PERCENT);
    else url.searchParams.delete(PARAM);
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
    setUnit(next);
  };

  return [unit, choose] as const;
}
