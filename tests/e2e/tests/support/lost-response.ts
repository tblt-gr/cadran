import type { Page } from '@playwright/test';
import { activeLedger } from './ledger';

/**
 * Lets the next POST matching `url` reach the server, then drops its response: the write is
 * committed while the browser sees a network failure, like a connection lost mid-save.
 */
export async function loseNextResponse(page: Page, url: string | RegExp): Promise<void> {
  let lost = false;
  await page.route(url, async (route) => {
    if (lost || route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    lost = true;
    const response = await route.fetch();
    // The page never sees this response, so the committed row is recorded here.
    if (response.ok()) activeLedger()?.record(response.url(), await response.json());
    await route.abort('connectionreset');
  });
}
