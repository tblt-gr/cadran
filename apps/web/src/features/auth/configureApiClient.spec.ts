import { createClient, createConfig } from '@cadran/api-client/client-factory';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from '@/features/auth/configureApiClient';
import { setLanguage } from '@/i18n';

function clearCookies() {
  for (const pair of document.cookie.split(';')) {
    const name = pair.trim().split('=')[0];
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    }
  }
}

function setup() {
  const fetch = vi.fn(async (_request: Request) => new Response('{}', { status: 200 }));
  const client = createClient(createConfig());
  const eject = configureApiClient(client);
  client.setConfig({ fetch: fetch as typeof globalThis.fetch });
  const sent = () => fetch.mock.calls.at(-1)![0];

  return { client, eject, sent };
}

describe('configureApiClient', () => {
  beforeEach(clearCookies);
  afterEach(clearCookies);

  it('puts the current cookie on a read and on a write', async () => {
    document.cookie = 'csrf_token=abc.123.def';
    const { client, sent } = setup();

    await client.get({ url: '/api/v1/thing' });
    expect(sent().headers.get('X-CSRF-TOKEN')).toBe('abc.123.def');

    await client.post({ url: '/api/v1/thing', body: {} });
    expect(sent().headers.get('X-CSRF-TOKEN')).toBe('abc.123.def');
  });

  it('reads the cookie again once it changes', async () => {
    document.cookie = 'csrf_token=first';
    const { client, sent } = setup();
    await client.post({ url: '/api/v1/thing', body: {} });

    document.cookie = 'csrf_token=second';
    await client.post({ url: '/api/v1/thing', body: {} });

    expect(sent().headers.get('X-CSRF-TOKEN')).toBe('second');
  });

  it('sends an empty header while no token cookie exists', async () => {
    const { client, sent } = setup();

    await client.get({ url: '/api/v1/session' });

    expect(sent().headers.get('X-CSRF-TOKEN')).toBe('');
  });

  it('takes the base URL and credentials from the configuration', async () => {
    const { client, sent } = setup();

    await client.get({ url: '/api/v1/thing' });

    expect(sent().url).toBe(`${window.location.origin}/api/v1/thing`);
    expect(sent().credentials).toBe('include');
  });

  it('asks the server for the texts of the active language', async () => {
    const { client, sent } = setup();

    await client.get({ url: '/api/v1/thing' });
    expect(sent().headers.get('Accept-Language')).toBe('fr');

    await setLanguage('en');
    await client.get({ url: '/api/v1/thing' });
    expect(sent().headers.get('Accept-Language')).toBe('en');
    await setLanguage('fr');
    window.localStorage.clear();
  });

  it('stops adding the header once ejected', async () => {
    document.cookie = 'csrf_token=abc';
    const { client, eject, sent } = setup();

    eject();
    await client.post({ url: '/api/v1/thing', body: {} });

    expect(sent().headers.has('X-CSRF-TOKEN')).toBe(false);
  });
});
