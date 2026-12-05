import type { IconName } from '@/components/ui/icon/Icon';
import type { RecapKpi } from '@/features/budget/monthly-budget/monthly-recap/totals-card/recapKpis';

type Tone = 'negative' | 'neutral' | 'positive';

/** The glyph and tone of each indicator card: the direction of the flow, never the colour alone. */
export const INDICATOR_CARDS: Record<RecapKpi, { icon: IconName; tone: Tone }> = {
  cashIncome: { icon: 'arrow-down', tone: 'positive' },
  nonCashBenefits: { icon: 'arrow-down', tone: 'neutral' },
  benefitSpending: { icon: 'arrow-up', tone: 'neutral' },
  budgetExpenses: { icon: 'arrow-up', tone: 'negative' },
  uncategorizedExpenses: { icon: 'arrow-up', tone: 'neutral' },
  budgetSurplus: { icon: 'balance', tone: 'neutral' },
  savingsTransfers: { icon: 'transfer', tone: 'neutral' },
  cashSavingsRate: { icon: 'goals', tone: 'positive' },
  savingsInflows: { icon: 'arrow-down', tone: 'neutral' },
  savingsWithdrawals: { icon: 'arrow-up', tone: 'neutral' },
  netSavingsTransfers: { icon: 'transfer', tone: 'neutral' },
  netSavingsRate: { icon: 'goals', tone: 'positive' },
};
