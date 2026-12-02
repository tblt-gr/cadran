import { test as base } from '@playwright/test';
import { Ledger, setActiveLedger } from './ledger';

/** The Playwright `test` of every journey: what a test creates, it removes when it ends. */
export const test = base.extend<{ ledgerCleanup: void }>({
  ledgerCleanup: [
    async ({ context }, use, testInfo) => {
      const ledger = new Ledger();
      ledger.track(context);
      setActiveLedger(ledger);
      await use();
      await ledger.clean(context.request, testInfo.annotations);
      setActiveLedger(null);
    },
    { auto: true, timeout: 30_000 },
  ],
});

export { expect } from '@playwright/test';
