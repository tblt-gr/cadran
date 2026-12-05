import { describe, expect, it } from 'vitest';
import { RECAP_KPIS } from '@/features/budget/monthly-budget/monthly-recap/totals-card/recapKpis';
import {
  goalPin,
  indicatorPin,
  isPinned,
  MAX_DASHBOARD_PINS,
  movePin,
  PINNABLE_INDICATORS,
  withoutPin,
  withPins,
} from './dashboardPins';

const GOAL = '00000000-0000-7000-8000-0000000000c1';

describe('dashboard pins', () => {
  it('offers the twelve flow indicators of the monthly flows summary', () => {
    expect(PINNABLE_INDICATORS).toEqual(RECAP_KPIS);
  });

  it('tells a pinned card by its kind and identifier', () => {
    const pins = [indicatorPin('cashIncome'), goalPin(GOAL)];

    expect(isPinned(pins, indicatorPin('cashIncome'))).toBe(true);
    expect(isPinned(pins, goalPin(GOAL))).toBe(true);
    expect(isPinned(pins, indicatorPin('netSavingsRate'))).toBe(false);
  });

  it('removes one card and keeps the order of the others', () => {
    const pins = [indicatorPin('cashIncome'), goalPin(GOAL), indicatorPin('netSavingsRate')];

    expect(withoutPin(pins, goalPin(GOAL))).toEqual([
      indicatorPin('cashIncome'),
      indicatorPin('netSavingsRate'),
    ]);
  });

  it('adds without duplicate and stops at the bound', () => {
    const full = PINNABLE_INDICATORS.slice(0, MAX_DASHBOARD_PINS - 1).map(indicatorPin);

    expect(withPins(full, [indicatorPin('cashIncome')])).toHaveLength(MAX_DASHBOARD_PINS - 1);
    expect(withPins(full, [goalPin(GOAL), indicatorPin('netSavingsRate')])).toHaveLength(
      MAX_DASHBOARD_PINS,
    );
  });

  it('moves a card by one place and leaves the edges alone', () => {
    const pins = [indicatorPin('cashIncome'), goalPin(GOAL)];

    expect(movePin(pins, 0, 1)).toEqual([goalPin(GOAL), indicatorPin('cashIncome')]);
    expect(movePin(pins, 0, -1)).toEqual(pins);
    expect(movePin(pins, 1, 1)).toEqual(pins);
  });
});
