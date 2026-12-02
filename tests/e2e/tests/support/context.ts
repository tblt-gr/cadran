import { test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { activeLedger } from './ledger';

/** Runs `run` on a fresh page of its own context, signed in and located like the current project. */
export async function withContext<T>(
  browser: Browser,
  options: BrowserContextOptions,
  run: (page: Page) => Promise<T>,
): Promise<T> {
  const { baseURL, ignoreHTTPSErrors, storageState, locale, timezoneId } = test.info().project.use;
  const context = await browser.newContext({
    baseURL,
    ignoreHTTPSErrors,
    storageState,
    locale,
    timezoneId,
    ...options,
  });
  const ledger = activeLedger();
  ledger?.track(context);
  try {
    return await run(await context.newPage());
  } finally {
    await ledger?.settle();
    await context.close();
  }
}

export function withViewport<T>(
  browser: Browser,
  { width, height, touch = false }: { width: number; height: number; touch?: boolean },
  run: (page: Page) => Promise<T>,
): Promise<T> {
  return withContext(
    browser,
    { viewport: { width, height }, hasTouch: touch, isMobile: touch },
    run,
  );
}
