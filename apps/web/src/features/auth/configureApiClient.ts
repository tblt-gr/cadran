import type { client as apiClient } from '@cadran/api-client/client';
import i18n from '@/i18n';

const CSRF_COOKIE = 'csrf_token';

/**
 * Reads the double-submit CSRF token the API plants as a readable cookie. The
 * backend rejects any mutation whose `X-CSRF-TOKEN` header does not match it.
 */
function csrfToken(): string {
  for (const pair of document.cookie.split(';')) {
    const [name, ...rest] = pair.trim().split('=');
    if (name === CSRF_COOKIE) {
      return decodeURIComponent(rest.join('='));
    }
  }

  return '';
}

/**
 * Configures the generated client once. `credentials: 'include'` keeps the same-origin session
 * cookie on every call, including the initial session probe before a cookie exists. The cookie is
 * read when each request is sent, so a replanted token is picked up by the next one; the header is
 * harmless on a safe GET and required on every mutation.
 */
export function configureApiClient(client: typeof apiClient): () => void {
  client.setConfig({ baseUrl: window.location.origin, credentials: 'include' });

  const intercept = (request: Request): Request => {
    request.headers.set('X-CSRF-TOKEN', csrfToken());
    // The server only uses it to pick the text of a problem or of a label it builds.
    request.headers.set('Accept-Language', i18n.language);

    return request;
  };

  client.interceptors.request.use(intercept);

  return () => client.interceptors.request.eject(intercept);
}
