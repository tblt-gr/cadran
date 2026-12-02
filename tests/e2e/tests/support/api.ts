import type { APIRequestContext, APIResponse } from '@playwright/test';
import { csrfHeaders } from './csrf';
import { activeLedger } from './ledger';

/** A creation made outside the page emits no page response, so it is recorded here. */
export async function apiPost(
  request: APIRequestContext,
  path: string,
  data: unknown,
): Promise<APIResponse> {
  const response = await request.post(path, { headers: await csrfHeaders(request), data });
  if (response.ok()) activeLedger()?.record(path, await response.json());
  return response;
}

export async function apiPut(
  request: APIRequestContext,
  path: string,
  data: unknown,
): Promise<APIResponse> {
  return request.put(path, { headers: await csrfHeaders(request), data });
}
