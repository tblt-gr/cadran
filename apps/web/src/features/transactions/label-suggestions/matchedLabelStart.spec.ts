import { describe, expect, it } from 'vitest';
import { matchedLabelStart } from './matchedLabelStart';

describe('matchedLabelStart', () => {
  it('matches the start of the label without case or accents', () => {
    expect(matchedLabelStart('Épargne mensuelle', 'epa')).toEqual({ start: 0, end: 3 });
  });

  it('matches the start of a later word', () => {
    expect(matchedLabelStart('Loyer appartement', ' app ')).toEqual({ start: 6, end: 9 });
  });

  it('ignores a match inside a word and an empty query', () => {
    expect(matchedLabelStart('Loyer', 'yer')).toBeNull();
    expect(matchedLabelStart('Loyer', '  ')).toBeNull();
  });
});
