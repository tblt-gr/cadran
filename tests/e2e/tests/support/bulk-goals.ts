import type { GoalEvaluation, GoalSummary } from '@cadran/api-client';
import { expect, type Page } from '@playwright/test';
import { parisMonthsAgo } from './dates';
import { goalEvaluation, goalSummary, goalVersion } from './goal-fixtures';

/** Deterministic goal rows keep layout and keyboard audits independent of the shared ledger. */
export async function installBulkGoalFixtures(page: Page, yearly = false) {
  const month = parisMonthsAgo(0);
  const year = month.slice(0, 4);
  const goals = [1, 2, 3, 4].map((number) =>
    goalSummary({
      id: `00000000-0000-7000-8000-00000000009${number}`,
      label: `Objectif groupé ${number}`,
      periodicity: yearly ? 'YEARLY' : 'MONTHLY',
      startPeriod: yearly ? year : `${year}-01`,
      currentVersion: goalVersion({ effectiveFrom: `${year}-01`, tolerance: '10' }),
    }),
  );
  let displayedGoals = goals;
  await page.route('**/api/v1/goals?*', (route) =>
    route.fulfill({
      json: { items: displayedGoals, total: displayedGoals.length, page: 1, pageSize: 100 },
    }),
  );
  await page.route('**/api/v1/goals/evaluations*', (route) =>
    route.fulfill({
      json: {
        months: yearly ? [] : [{ period: month, items: displayedGoals.map(evaluation) }],
        years: yearly ? [{ period: year, items: displayedGoals.map(evaluation) }] : [],
      },
    }),
  );
  return {
    month,
    year,
    goals,
    clearGoals: () => {
      displayedGoals = [];
    },
  };
}

function evaluation(goal: GoalSummary): GoalEvaluation {
  return goalEvaluation({
    goalId: goal.id,
    label: goal.label,
    periodicity: goal.periodicity,
    achieved: null,
    gap: null,
    status: 'NOT_CALCULABLE',
    reason: 'NO_DATA',
    tolerance: { value: '10', assetCode: 'EUR' },
    withinTolerance: null,
    formula: {
      key: 'goals.formula.amount',
      operands: { target: '1000', achieved: null, tolerance: '10', income: null, ratio: null },
    },
  });
}

/** Opens either shared confirmation without writing the ledger. */
export async function openBulkGoalConfirmation(page: Page, action: 'stop' | 'delete') {
  const { month } = await installBulkGoalFixtures(page);
  await page.goto(`/budget/${month.replace('-', '/')}?panel=goals`);
  await expect(page.locator('[data-goal-id]')).toHaveCount(4);
  await page
    .getByRole('button', { name: 'Sélectionner les objectifs affichés', exact: true })
    .click();
  await page.getByRole('checkbox', { name: 'Sélectionner tous les objectifs affichés' }).check();
  await page
    .getByRole('button', { name: action === 'stop' ? 'Arrêter' : 'Supprimer', exact: true })
    .click();
  return action === 'stop' ? 'Arrêter' : 'Supprimer';
}
