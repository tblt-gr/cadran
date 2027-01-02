import { describe, expect, it } from 'vitest';

import { accountErrorDay, AccountRequestError } from './accountError';

function refused(status: number, type?: string) {
  return new AccountRequestError({ response: new Response(null, { status }), error: { type } });
}

describe('AccountRequestError', () => {
  it('ranks a feature problem type above the status', () => {
    expect(refused(409, '/problems/account-archived').kind).toBe('archived');
    expect(refused(409, '/problems/stale-account-order').kind).toBe('stale');
  });

  it('names the last movement a closing date would leave behind', () => {
    const error = new AccountRequestError({
      response: new Response(null, { status: 422 }),
      error: {
        type: '/problems/account-closing-before-movement',
        lastMovementOn: '2026-08-12',
      } as never,
    });

    expect(error.kind).toBe('closingBeforeMovement');
    expect(accountErrorDay(error)).toBe('2026-08-12');
  });

  it('shows a refused session as unauthorized, never as a network failure', () => {
    expect(refused(401).kind).toBe('unauthorized');
    expect(refused(403).kind).toBe('unauthorized');
  });

  it('falls back on the status for conflicts, invalid requests and the rest', () => {
    expect(refused(409).kind).toBe('conflict');
    expect(refused(400).kind).toBe('invalid');
    expect(refused(500).kind).toBe('network');
  });
});
