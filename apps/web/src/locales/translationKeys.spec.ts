/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import en from './en/translation.json';
import fr from './fr/translation.json';

/**
 * Families whose keys are assembled by a helper, so no source string spells them or their
 * parent. Each entry names the consuming file. Everything below the namespace counts as used.
 */
const DYNAMIC_NAMESPACES: readonly string[] = [
  // features/goals/goal-panel/goalEvaluationText.ts (the key is sent by the API)
  'goals.formula',
  // features/portfolio/valuations/valuationLabels.ts
  'portfolio.valuations.entryMode',
  // features/portfolio/valuations/valuationLabels.ts
  'portfolio.valuations.flags',
  // features/portfolio/valuations/valuationLabels.ts
  'portfolio.valuations.flagSentences',
  // features/portfolio/valuations/valuationLabels.ts
  'portfolio.valuations.lineQuality',
  // features/portfolio/valuations/valuationLabels.ts
  'portfolio.valuations.summaryQuality',
  // features/portfolio/life-insurance/contract-tab/ContractTab.tsx
  'portfolio.lifeInsurance.management',
  // features/budget/monthly-budget/monthly-recap/wealth-card/stale-valuations/StaleValuations.tsx
  'budget.monthly.recap.wealth.staleList',
];

type Dictionary = { [key: string]: string | Dictionary };

function flatten(dictionary: Dictionary, prefix = ''): Map<string, string> {
  return new Map(
    Object.entries(dictionary).flatMap(([name, value]) =>
      typeof value === 'string'
        ? [[`${prefix}${name}`, value] as const]
        : [...flatten(value, `${prefix}${name}.`)],
    ),
  );
}

function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\{-?\s*([^,}\s]+)/g)].map((match) => match[1]))].sort();
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) && !/\.(spec|d)\./.test(entry) ? [path] : [];
  });
}

interface References {
  /** Complete string literals: a key, or the namespace a helper completes. */
  literals: Set<string>;
  /** Static start of a template or concatenation, such as `a.b.` in `a.b.${x}`. */
  prefixes: Set<string>;
}

function references(sources: readonly string[]): References {
  const found: References = { literals: new Set(), prefixes: new Set() };
  // A prefix without a dot would mark a whole top-level section as used.
  const addPrefix = (text: string) => {
    if (text.includes('.')) found.prefixes.add(text);
  };
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node)) found.literals.add(node.text);
    else if (ts.isTemplateExpression(node)) addPrefix(node.head.text);
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
      ts.isStringLiteralLike(node.left)
    )
      addPrefix(node.left.text);
    ts.forEachChild(node, visit);
  };
  sources.forEach((source, index) =>
    visit(ts.createSourceFile(`${index}.tsx`, source, ts.ScriptTarget.Latest, false)),
  );
  return found;
}

function orphans(
  keys: Iterable<string>,
  { literals, prefixes }: References,
  dynamic: readonly string[] = DYNAMIC_NAMESPACES,
): string[] {
  const starts = [...prefixes, ...dynamic.map((namespace) => `${namespace}.`)];
  return [...new Set([...keys].map((key) => key.replace(/_(one|other)$/, '')))].filter((key) => {
    const parent = key.slice(0, Math.max(key.lastIndexOf('.'), 0));
    return !(
      literals.has(key) ||
      // A one-word parent such as `accounts` is also a query key or a route segment.
      (parent.includes('.') && literals.has(parent)) ||
      starts.some((start) => key.startsWith(start))
    );
  });
}

const french = flatten(fr);
const english = flatten(en);

describe('translations', () => {
  it('has the same keys and placeholders in French and English', () => {
    expect([...english.keys()].sort()).toEqual([...french.keys()].sort());
    const mismatched = [...french].filter(
      ([key, text]) => String(placeholders(text)) !== String(placeholders(english.get(key) ?? '')),
    );
    expect(mismatched.map(([key]) => key)).toEqual([]);
  });

  it('holds no key that the application never reads', () => {
    const files = sourceFiles(join(__dirname, '..'));
    expect(files.length).toBeGreaterThan(0);
    const found = references(files.map((file) => readFileSync(file, 'utf8')));
    // `$t(a.b)` inside a text reads another key.
    for (const text of [...french.values(), ...english.values()])
      for (const match of text.matchAll(/\$t\(([^),]+)/g)) found.literals.add(match[1].trim());
    expect(orphans(french.keys(), found)).toEqual([]);
  }, 30_000);

  it('reads literals, templates, concatenations and parent namespaces', () => {
    const found = references([
      "t('a.full'); t(`b.pre.${x}`); t('c.cat.' + x); const ns = 'd.parent'; const q = ['e'];",
    ]);
    const keys = ['a.full_one', 'a.full_other', 'b.pre.x', 'c.cat.y', 'd.parent.z'];
    expect(orphans(keys, found, [])).toEqual([]);
    expect(orphans(['a.unused', 'e.unused', 'd.parent.deep.z'], found, [])).toEqual([
      'a.unused',
      'e.unused',
      'd.parent.deep.z',
    ]);
  });
});
