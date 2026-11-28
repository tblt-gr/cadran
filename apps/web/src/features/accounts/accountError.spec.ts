import { describe, expect, it } from 'vitest';

import { AccountRequestError } from './accountError';

function refused(status: number, type?: string) {
  return new AccountRequestError({ response: new Response(null, { status }), error: { type } });
}

describe('AccountRequestError', () => {
  it('ranks a feature problem type above the status', () => {
    expect(refused(409, '/problems/account-archived').kind).toBe('archived');
    expect(refused(409, '/problems/stale-account-order').kind).toBe('stale');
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
