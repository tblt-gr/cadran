import { describe, expect, it } from 'vitest';
import { idempotencyOptions } from '@/features/auth/apiOptions';

describe('idempotencyOptions', () => {
  it('carries only the idempotency key of the submit', () => {
    expect(idempotencyOptions('key-1')).toEqual({ headers: { 'Idempotency-Key': 'key-1' } });
  });
});
