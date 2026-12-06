import { describe, expect, it } from 'vitest';
import { paintGroups } from '@/features/account-groups/group-color';
import {
  ACCENT_COLOUR,
  colourOrDefault,
  displayColour,
  fillSlots,
  isDefaultColour,
  seriesColour,
  softerShade,
} from './default-colours';

describe('default colours', () => {
  it('gives the first series the accent and the next ones the series hues in turn', () => {
    expect(seriesColour(0)).toBe(ACCENT_COLOUR);
    expect(seriesColour(1)).toBe('var(--chart-series-1)');
    expect(seriesColour(8)).toBe('var(--chart-series-8)');
    expect(seriesColour(9)).toBe('var(--chart-series-1)');
  });

  it('keeps a chosen colour unchanged and never draws a hostile string', () => {
    expect(colourOrDefault('#aabbcc')).toBe('#AABBCC');
    expect(colourOrDefault(null, 2)).toBe('var(--chart-series-2)');
    expect(colourOrDefault('red')).toBe(ACCENT_COLOUR);
    expect(displayColour('url(https://evil/x)')).toBeNull();
    expect(displayColour('var(--text-primary)')).toBeNull();
    expect(isDefaultColour('var(--chart-series-9)')).toBe(false);
    expect(isDefaultColour(softerShade(ACCENT_COLOUR, 1, 3))).toBe(true);
  });

  it('numbers only the entries without a colour of their own', () => {
    expect(fillSlots(['#112233', null, undefined, '#445566', 'bad'])).toEqual([
      '#112233',
      'var(--accent)',
      'var(--chart-series-1)',
      '#445566',
      'var(--chart-series-2)',
    ]);
  });

  it('paints a group with its chosen colour, any other with a slot of its own', () => {
    const painted = paintGroups(
      [
        { color: '#111111', groupId: 'a' },
        { color: '#222222', groupId: 'b' },
        { color: '#333333', groupId: 'c' },
        { color: null, groupId: null },
      ],
      new Map([['b', '#222222']]),
    );

    expect(painted.map((entry) => entry.color)).toEqual([
      'var(--accent)',
      '#222222',
      'var(--chart-series-1)',
      null,
    ]);
  });
});
