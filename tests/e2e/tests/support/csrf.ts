import type { APIRequestContext } from '@playwright/test';

/** The double-submit header of a mutation. A safe request first replants a missing or stale cookie. */
export async function csrfHeaders(request: APIRequestContext): Promise<Record<string, string>> {
  await request.get('/api/v1/status');
  const { cookies } = await request.storageState();
  const token = cookies.find((cookie) => cookie.name === 'csrf_token');
  if (!token) throw new Error('No CSRF cookie was issued.');
  return { 'X-CSRF-TOKEN': decodeURIComponent(token.value) };
}
