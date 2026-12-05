import type { PeriodFlow } from '@cadran/api-client';
import type { TFunction } from 'i18next';
import { monthName } from '@/lib/monthLabel';

type Excluded = PeriodFlow['excludedMonths'][number];

function ordinal(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
}

/** The month with its year, such as "mars 2026". */
export function monthWithYear(month: string, language: string): string {
  return `${monthName(month, language)} ${month.slice(0, 4)}`;
}

/** The months left out, consecutive months of one state read as a range. */
export function excludedText(excluded: readonly Excluded[], language: string, t: TFunction) {
  const runs: { first: string; last: string; state: Excluded['state'] }[] = [];
  for (const { month, state } of excluded) {
    const run = runs[runs.length - 1];
    if (run && run.state === state && ordinal(month) === ordinal(run.last) + 1) run.last = month;
    else runs.push({ first: month, last: month, state });
  }

  return runs
    .map(({ first, last, state }) => {
      const months =
        first === last
          ? monthWithYear(first, language)
          : t('reports.flow.range', {
              from: monthWithYear(first, language),
              to: monthWithYear(last, language),
            });
      return t(`reports.flow.excluded.${state}`, { months });
    })
    .join(', ');
}

/** First and last day of the counted months, for the links to their transactions. */
export function countedDays(flow: PeriodFlow): { from: string; to: string } {
  const excluded = new Set(flow.excludedMonths.map((item) => item.month));
  let first: string | null = null;
  let last: string | null = null;
  for (let at = ordinal(flow.period.from); at <= ordinal(flow.period.to); at += 1) {
    const month = `${Math.floor((at - 1) / 12)}-${String(((at - 1) % 12) + 1).padStart(2, '0')}`;
    if (excluded.has(month)) continue;
    first ??= month;
    last = month;
  }
  const start = first ?? flow.period.from;
  const end = last ?? flow.period.to;
  const lastDay = new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)), 0));

  return { from: `${start}-01`, to: lastDay.toISOString().slice(0, 10) };
}
