import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { QUERY_FAMILIES, UPCOMING_FAMILIES } from './lib/queryFamilies';
import { routeTable } from './lib/routeTable';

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

function offenders(pattern: RegExp, ...allowed: string[]): string[] {
  return files
    .filter(({ path, text }) => !allowed.includes(path) && pattern.test(text))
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

describe('the workspace day and months have one home', () => {
  it('never reads the browser day', () => {
    expect(offenders(/todayInBrowser/)).toEqual([]);
    expect(
      offenders(
        /new Date\(\)/,
        'lib/workspaceTime.ts',
        'features/auth/useWorkspaceToday.ts',
        'AuthenticatedApp.routes.tsx',
      ),
    ).toEqual([]);
  });

  it('never cuts the UTC day out of an instant', () => {
    expect(offenders(/At\??\.slice\(0, 10\)/)).toEqual([]);
  });

  it('formats month names in lib only', () => {
    const outsideLib = offenders(/Intl\.DateTimeFormat\([^;]*?month: 'long'/).filter(
      (path) => !path.startsWith('lib/'),
    );

    expect(outsideLib).toEqual([]);
  });
});

describe('budget pages are served under /budget only', () => {
  // A literal opening on a retired page path; API paths start with /api/v1.
  const oldPath = /['"`]\/(?:transactions|categories)(?=['"`/?#]|\$\{)/;

  it('builds no retired page address', () => {
    expect(oldPath.test("href: '/transactions/recurrences'")).toBe(true);
    expect(oldPath.test('`/categories?${query}`')).toBe(true);
    expect(oldPath.test("'/api/v1/transactions'")).toBe(false);
    expect(offenders(oldPath)).toEqual([]);
  });

  it('keeps the retired patterns of the route table as redirects only', () => {
    const retired = routeTable.filter(({ pattern }) =>
      /^\^\\\/(?:transactions|categories)/.test(pattern.source),
    );

    expect(retired).toHaveLength(6);
    expect(retired.filter((entry) => !('alias' in entry))).toEqual([]);
  });
});

describe('query invalidation names have one registry', () => {
  const code = files.filter(({ path }) => /\.tsx?$/.test(path) && !path.startsWith('lib/testing/'));
  // A key written as a literal, as a `…Key` / `…_KEY` constant, or as the local `queryKey`.
  const keyPattern =
    /(?:queryKey\s*[:=]|(?:Key|KEY)\s*=)(?:\s*\([^)]*\)\s*=>|[^;[\]{}]*?\?)?\s*\[([^\]]*)/g;
  const keys = code.flatMap(({ path, text }) =>
    [...text.matchAll(keyPattern)].flatMap(([, content = '']) => {
      const family = /^\s*'([^']+)'/.exec(content)?.[1];
      return family ? [{ path, family, content }] : [];
    }),
  );
  // An invalidation names a family without reading it, so it does not count as a use.
  const invalidating =
    /(?:invalidate|cancel|refetch|remove)Queries\(\s*\{\s*queryKey:\s*\[[^\]]*\]/g;
  const read = code.flatMap(({ text }) =>
    [...text.replace(invalidating, '').matchAll(keyPattern)].flatMap(
      ([, content = '']) => /^\s*'([^']+)'/.exec(content)?.[1] ?? [],
    ),
  );

  it('registers every family a key names', () => {
    const registered: readonly string[] = QUERY_FAMILIES;
    expect(keys.filter(({ family }) => !registered.includes(family))).toEqual([]);
  });

  it('registers no family that no query uses', () => {
    expect(QUERY_FAMILIES.filter((family) => !read.includes(family))).toEqual([]);
  });

  it('refreshes every read keyed on the upcoming preference', () => {
    const upcoming: readonly string[] = UPCOMING_FAMILIES;
    const keyed = keys.filter(({ content }) => content.includes('includeUpcoming'));

    expect(keyed.length).toBeGreaterThan(0);
    expect(keyed.filter(({ family }) => !upcoming.includes(family))).toEqual([]);
  });
});
