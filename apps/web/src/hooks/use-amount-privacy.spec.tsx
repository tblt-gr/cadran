import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.spec.{ts,tsx}'], {
  eager: true,
  import: 'default',
  query: '?raw',
});

const MEMOISATION = [
  /\bmemo\s*[(<]/,
  /import\s+(?:[\w*\s]+,\s*)?\{[^}]*\bmemo\b[^}]*\}\s*from\s*['"]react['"]/,
];

const usesMemo = (source: string) => MEMOISATION.some((pattern) => pattern.test(source));

describe('amount privacy caching contract', () => {
  it('recognises React memoisation without confusing it with useMemo', () => {
    expect(usesMemo("import { memo } from 'react';")).toBe(true);
    expect(usesMemo("import React, { useState, memo as pure } from 'react';")).toBe(true);
    expect(usesMemo('export const Row = React.memo(RowView);')).toBe(true);
    expect(usesMemo('const Row = memo<RowProps>(RowView);')).toBe(true);
    expect(usesMemo("import { useMemo } from 'react';\nuseMemo(() => 1, []);")).toBe(false);
  });

  it('keeps React.memo out of the sources, so a privacy toggle reaches every amount', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    const offenders = Object.entries(sources)
      .filter(([, source]) => usesMemo(source))
      .map(([file]) => file);

    expect(
      offenders,
      'A memoised component can keep an amount on screen after it is hidden. Amounts are ' +
        'formatted by pure functions, so nothing may cache their output: see the contract in ' +
        'the header comment of src/lib/amountPrivacy.ts.',
    ).toEqual([]);
  });
});
