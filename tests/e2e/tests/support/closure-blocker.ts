import type { AccountPage, PeriodStatus } from '@cadran/api-client';
import { expect, type APIRequestContext } from '@playwright/test';
import { csrfHeaders } from './csrf';

export const CLOSURE_BLOCKER_LABEL = 'E2E blocage clôture';

async function periodStatus(request: APIRequestContext, month: string): Promise<PeriodStatus> {
  const response = await request.get(`/api/v1/periods/${month}`);
  expect(response.ok(), 'the audited month can be read').toBe(true);
  return (await response.json()) as PeriodStatus;
}

/** The demo ledger closes every ended month, and a closed month lists no blocker. */
async function reopen(request: APIRequestContext, month: string): Promise<boolean> {
  const { closed, closure } = await periodStatus(request, month);
  if (!closed) return false;
  const reopened = await request.post(`/api/v1/periods/${month}/reopening`, {
    headers: await csrfHeaders(request),
    data: { version: closure!.version, reason: 'e2e: closure blocker' },
  });
  expect(reopened.ok(), 'the audited month is reopened').toBe(true);
  return true;
}

/** Closes the month again, since other journeys read it as closed. */
async function closeAgain(request: APIRequestContext, month: string): Promise<void> {
  const { blockers } = await periodStatus(request, month);
  const overrides = Object.fromEntries(
    blockers.map(({ condition }) => [condition, 'e2e: closure blocker']),
  );
  const closed = await request.put(`/api/v1/periods/${month}/closure`, {
    headers: await csrfHeaders(request),
    data: { overrides },
  });
  expect(closed.ok(), 'the audited month is closed again').toBe(true);
}

/**
 * One stable account with no balance, which therefore always blocks a closing of `month`, left
 * open until the returned function restores its state. The account is deliberately not tracked for cleanup: an archived account would keep
 * blocking the months before its archival. It opens with that month, since an account cannot open
 * inside a closed one.
 */
export async function ensureClosureBlocker(
  request: APIRequestContext,
  month: string,
): Promise<() => Promise<void>> {
  const reopened = await reopen(request, month);
  const restore = () => (reopened ? closeAgain(request, month) : Promise.resolve());
  for (let page = 1; ; page++) {
    const response = await request.get(`/api/v1/accounts?pageSize=100&page=${page}`);
    expect(response.ok(), 'the accounts can be listed').toBe(true);
    const body = (await response.json()) as AccountPage;
    const existing = body.items.find((account) => account.label === CLOSURE_BLOCKER_LABEL);
    if (existing) {
      expect(existing.openedOn <= `${month}-01`, 'the blocker is open on that month').toBe(true);
      return restore;
    }
    if (body.items.length === 0 || page * 100 >= body.total) break;
  }
  const created = await request.post('/api/v1/accounts', {
    headers: await csrfHeaders(request),
    data: {
      label: CLOSURE_BLOCKER_LABEL,
      assetCode: 'EUR',
      kind: 'CURRENT',
      productCode: null,
      productModelId: null,
      institution: null,
      maskedIdentifier: null,
      valuationMode: 'SNAPSHOTS',
      liquidityLevel: 'IMMEDIATE',
      includeInNetWorth: false,
      includeInEmergencyFund: false,
      openedOn: `${month}-01`,
      closedOn: null,
      primaryGroupId: null,
    },
  });
  expect(created.status(), 'the blocking account is created').toBe(201);
  return restore;
}
