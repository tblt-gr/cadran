import { describe, expect, it } from 'vitest';
import { featureDependencyViolations } from './feature-dependencies.mjs';

function file(path, ...imported) {
  return {
    path,
    source: imported.map((target) => `import { x } from '@/features/${target}/x';`).join('\n'),
  };
}

const accountsToDashboard = file('features/accounts/AccountsPage.tsx', 'dashboard');
const dashboardToAccounts = file('features/dashboard/DashboardPage.tsx', 'accounts');

describe('featureDependencyViolations', () => {
  it('fails on two features importing each other and names the files', () => {
    const violations = featureDependencyViolations([accountsToDashboard, dashboardToAccounts], []);

    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('accounts|dashboard');
    expect(violations[0]).toContain('features/accounts/AccountsPage.tsx');
    expect(violations[0]).toContain('features/dashboard/DashboardPage.tsx');
  });

  it('accepts a one-way dependency', () => {
    expect(featureDependencyViolations([dashboardToAccounts], [])).toEqual([]);
  });

  it('accepts a known two-way pair', () => {
    expect(
      featureDependencyViolations(
        [accountsToDashboard, dashboardToAccounts],
        ['accounts|dashboard'],
      ),
    ).toEqual([]);
  });

  it('fails on a known pair that is no longer two-way', () => {
    expect(featureDependencyViolations([dashboardToAccounts], ['accounts|dashboard'])).toEqual([
      expect.stringContaining('no longer two-way'),
    ]);
  });

  it('reads dynamic imports and re-exports', () => {
    const violations = featureDependencyViolations(
      [
        {
          path: 'features/accounts/a.ts',
          source: "const page = () => import('@/features/dashboard/DashboardPage');",
        },
        { path: 'features/dashboard/b.ts', source: "export { x } from '@/features/accounts/x';" },
      ],
      [],
    );

    expect(violations).toEqual([expect.stringContaining('accounts|dashboard')]);
  });

  it.each(['components/ui/x.tsx', 'lib/x.ts', 'hooks/x.ts'])(
    'fails when %s imports a feature',
    (path) => {
      expect(featureDependencyViolations([file(path, 'accounts')], [])).toEqual([
        expect.stringContaining(`${path}: `),
      ]);
    },
  );

  it('lets account-groups import auth and no other feature', () => {
    expect(featureDependencyViolations([file('features/account-groups/a.ts', 'auth')], [])).toEqual(
      [],
    );
    expect(
      featureDependencyViolations([file('features/account-groups/a.ts', 'dashboard')], []),
    ).toEqual([expect.stringContaining('may import no feature but auth (dashboard)')]);
  });
});
