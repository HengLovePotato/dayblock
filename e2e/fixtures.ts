import { test as base, expect, type Page } from '@playwright/test';

/** Expected API refusals the journeys provoke on purpose (e.g. an overlapping block). */
const EXPECTED = [/status of 409 \(Conflict\)/];

/** Fails a test if the page logs an unexpected console error or throws. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !EXPECTED.some((re) => re.test(msg.text()))) {
          errors.push(`${msg.text()} @ ${msg.location().url}`);
        }
      });
      page.on('pageerror', (err) => errors.push(String(err)));
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Day timeline')).toBeVisible();
}

/** The main navigation: header links on desktop, the bottom bar on phones. */
export function nav(page: Page, isMobile: boolean) {
  return page.getByRole('navigation', { name: isMobile ? 'Main mobile' : 'Main' });
}
