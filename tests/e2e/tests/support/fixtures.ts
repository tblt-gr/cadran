import { expect, type Page } from '@playwright/test';
import { settled } from './page';

/** The detail pages of the demo ledger the dynamic routes start from, resolved once per spec. */
export interface Fixtures {
  account: string;
  portfolio: string;
  insurance: string;
  instrument: string;
}

export async function resolveFixtures(page: Page): Promise<Fixtures> {
  async function link(path: string, pattern: RegExp, label?: RegExp): Promise<string> {
    await page.goto(path);
    await settled(page);
    const links = label ? page.getByRole('link', { name: label }) : page.locator('a[href]');
    let href: string | undefined;
    await expect
      .poll(
        async () => {
          const hrefs = await links.evaluateAll((items) =>
            items.map((item) => item.getAttribute('href') ?? ''),
          );
          href = hrefs.find((item) => pattern.test(item));
          return href;
        },
        { message: `Required audit fixture missing on ${path}: ${pattern}` },
      )
      .toBeTruthy();
    return href!.split('?')[0]!;
  }
  return {
    // Never an account a journey created, which holds no history.
    account: await link('/accounts', /^\/accounts\/[0-9a-f-]{36}$/, /^(?!E2E )/),
    portfolio: await link('/accounts', /^\/portfolios\/[0-9a-f-]{36}$/, /Compte-titres/),
    instrument: await link(
      '/investments/instruments',
      /^\/investments\/instruments\/[0-9a-f-]{36}$/,
    ),
    insurance: await link('/accounts', /^\/portfolios\/[0-9a-f-]{36}$/, /Assurance/i),
  };
}
