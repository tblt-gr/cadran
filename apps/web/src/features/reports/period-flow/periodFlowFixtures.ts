import type { PeriodFlow } from '@cadran/api-client';

const metric = { value: null, assetCode: null, reason: 'NO_MOVEMENTS' as const };
const figures = { income: metric, expenses: metric, balance: metric };

/** A period without movement, for the pages that only need the flow card to stay quiet. */
export const emptyPeriodFlow: PeriodFlow = {
  period: { from: '2026-01', to: '2026-12' },
  mode: 'TOTAL',
  incompleteMonths: 'exclude',
  axis: null,
  monthCount: 0,
  excludedMonths: [],
  state: 'EMPTY',
  quality: 'CURRENT',
  pendingCount: 0,
  savingsTransfersExceed: false,
  total: figures,
  periodTotal: null,
  nodes: [],
  links: [],
  mergedCategories: [],
};
