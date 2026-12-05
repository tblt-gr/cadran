import { describe, expect, it } from 'vitest';
import { isChecked, localeLiterals } from './locale-literals.mjs';

const texts = (source) => localeLiterals('a.tsx', source).map(({ text }) => text);

describe('localeLiterals', () => {
  it('finds locale tags and French sentences in strings, templates and JSX', () => {
    expect(texts(`f('fr'); g("fr-FR");`)).toEqual(['fr', 'fr-FR']);
    expect(texts('const a = `Non renseigné ${x}`;')).toEqual(['Non renseigné']);
    expect(texts('const b = <p>Chargé</p>;')).toEqual(['Chargé']);
  });

  it('accepts keys, other locales, comments and regular expressions', () => {
    expect(texts(`// Épargne\nt('a.b'); h('en-US'); s.replace(/œ/g, 'oe');`)).toEqual([]);
  });

  it('leaves specs, fixtures and the language module out', () => {
    expect(isChecked('features/a/A.tsx')).toBe(true);
    for (const path of ['A.spec.tsx', 'a/annualFixtures.ts', 'lib/testing/x.ts', 'i18n.ts'])
      expect(isChecked(path)).toBe(false);
  });
});
