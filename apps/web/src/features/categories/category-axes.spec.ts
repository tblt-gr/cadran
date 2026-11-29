import { describe, expect, it } from 'vitest';
import { ANALYTIC_AXES, sortAxes, toggleAxis } from './category-axes';

describe('sortAxes', () => {
  it('orders need, then regularity, then usage', () => {
    expect(sortAxes(['PROFESSIONAL', 'VARIABLE', 'DISCRETIONARY', 'ESSENTIAL', 'FIXED'])).toEqual([
      'ESSENTIAL',
      'DISCRETIONARY',
      'FIXED',
      'VARIABLE',
      'PROFESSIONAL',
    ]);
  });

  it('keeps an empty selection empty', () => {
    expect(sortAxes([])).toEqual([]);
  });
});

describe('ANALYTIC_AXES', () => {
  it('lists the six axes in the one display order', () => {
    expect(ANALYTIC_AXES).toEqual([
      'ESSENTIAL',
      'DISCRETIONARY',
      'FIXED',
      'VARIABLE',
      'PERSONAL',
      'PROFESSIONAL',
    ]);
  });
});

describe('toggleAxis', () => {
  it('adds an axis in display order and removes a present one', () => {
    expect(toggleAxis(['PERSONAL'], 'ESSENTIAL')).toEqual(['ESSENTIAL', 'PERSONAL']);
    expect(toggleAxis(['ESSENTIAL', 'PERSONAL'], 'ESSENTIAL')).toEqual(['PERSONAL']);
  });
});
