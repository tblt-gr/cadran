import type { InstrumentStatusFilter } from './instrument-filters/InstrumentFilters';

export interface InstrumentUrlFilters {
  q: string;
  status: InstrumentStatusFilter;
}

export function readInstrumentUrlFilters(search: string): InstrumentUrlFilters {
  const params = new URLSearchParams(search);
  const status = params.get('status');
  return {
    q: params.get('q') ?? '',
    status: status === 'inactive' || status === 'all' ? status : 'active',
  };
}

/** The current location carrying these filters; defaults are left out, the rest is kept. */
export function instrumentFiltersHref(
  location: Pick<Location, 'pathname' | 'search' | 'hash'>,
  { q, status }: InstrumentUrlFilters,
): string {
  const params = new URLSearchParams(location.search);
  if (q === '') params.delete('q');
  else params.set('q', q);
  if (status === 'active') params.delete('status');
  else params.set('status', status);
  const search = params.toString();
  return `${location.pathname}${search === '' ? '' : `?${search}`}${location.hash}`;
}
