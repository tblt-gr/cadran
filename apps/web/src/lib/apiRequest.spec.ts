import { describe, expect, it } from 'vitest';
import { assertOk, isOk, ProblemError, problemError, unwrap } from '@/lib/apiRequest';

const response = (status: number) => new Response(null, { status });

describe('ProblemError', () => {
  it('reads the status from the response and the rest from the problem body', () => {
    const body = { type: '/problems/x', code: 'x_code', field: 'label', status: 599 };
    const error = new ProblemError({ response: response(422), error: body });

    expect(error).toMatchObject({
      status: 422,
      type: '/problems/x',
      code: 'x_code',
      field: 'label',
      problem: body,
    });
  });

  it('keeps no member from a body-less 500', () => {
    const error = new ProblemError({ response: response(500), error: '' });

    expect(error.status).toBe(500);
    expect([error.type, error.code, error.field, error.problem]).toEqual(Array(4).fill(undefined));
  });

  it('uses status 0 for a network failure', () => {
    expect(new ProblemError({ error: new TypeError('offline') }).status).toBe(0);
  });
});

describe('unwrap', () => {
  it('returns the data of a successful response', () => {
    const result = { response: response(200), data: { id: 1 } };

    expect(isOk(result)).toBe(true);
    expect(unwrap(result, problemError)).toEqual({ id: 1 });
  });

  it.each([
    ['a refused response', { response: response(409), data: { id: 1 } }],
    ['a success without data', { response: response(200) }],
    ['no response', {}],
  ])('throws on %s', (_name, result) => {
    expect(isOk(result)).toBe(false);
    expect(() => unwrap(result, problemError)).toThrow(ProblemError);
  });

  it('throws what the supplied factory builds', () => {
    const own = new Error('own');

    expect(() => unwrap({ response: response(500) }, () => own)).toThrow(own);
  });
});

describe('assertOk', () => {
  it('accepts a 204 without data', () => {
    expect(() => assertOk({ response: response(204) }, problemError)).not.toThrow();
  });

  it('throws on a refusal', () => {
    expect(() => assertOk({ response: response(403) }, problemError)).toThrow(ProblemError);
  });
});
