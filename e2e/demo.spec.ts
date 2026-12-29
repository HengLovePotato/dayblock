import { expect, nav, signIn, test } from './fixtures';

// Read-only tour of the seeded demo account (npm run db:seed).
test('demo account: day, tasks, insights and settings', async ({ page, isMobile }) => {
  await signIn(page, 'maya@dayblock.app', 'dayblock-demo');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Team stand-up, 09:30 to 09:45/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Lunch, 12:30 to 13:15/ })).toBeVisible();

  // Running late opens a preview whatever the time of day; close it without applying.
  await page.getByRole('button', { name: 'Running late' }).click();
  const reflow = page.getByRole('dialog', { name: 'Running late' });
  await expect(reflow.getByText(/Unfinished work moves to start from/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(reflow).toBeHidden();

  await nav(page, isMobile).getByRole('link', { name: 'Tasks' }).click();
  await expect(page.getByRole('link', { name: /Prepare investor update/ })).toBeVisible();
  await page.getByRole('link', { name: /Prepare investor update/ }).click();
  await expect(page.getByText('learned for this area')).toBeVisible();

  await nav(page, isMobile).getByRole('link', { name: 'Insights' }).click();
  await expect(page.getByText(/^Your work takes/)).toBeVisible();
  await expect(page.getByText('Deep work takes 1.39× your estimate.')).toBeVisible();

  await nav(page, isMobile).getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Kuala_Lumpur');
});
