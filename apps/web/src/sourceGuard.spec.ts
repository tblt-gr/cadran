import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

function sources(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(tsx?|css)$/.test(entry) && !/\.spec\./.test(entry) ? [path] : [];
  });
}

const files = sources(__dirname).map((path) => ({
  path: relative(__dirname, path),
  text: readFileSync(path, 'utf8'),
}));

function offenders(pattern: RegExp, allowed?: string): string[] {
  return files
    .filter(({ path, text }) => path !== allowed && pattern.test(text))
    .map(({ path }) => path);
}

describe('request and panel plumbing stays in one place', () => {
  it('scans the sources', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('configures the API client once, never per call', () => {
    expect(offenders(/authApiOptions/)).toEqual([]);
  });

  it('sets the retry default once', () => {
    expect(offenders(/\bretry: false\b/, 'lib/queryClient.ts')).toEqual([]);
  });

  it('checks a response in one place', () => {
    expect(offenders(/response\?\.ok\b/, 'lib/apiRequest.ts')).toEqual([]);
  });

  it('draws the state panel from one rule', () => {
    expect(
      offenders(/min-height: 14rem/, 'components/ui/query-state/QueryState.module.css'),
    ).toEqual([]);
  });
});
