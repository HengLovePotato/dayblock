import { expect, nav, test } from './fixtures';

// A new user's first day: register, add a task, plan tomorrow around a meeting, run a block today
// with the timer, finish the task and see Dayblock start learning. Independent of the clock: the
// plan is made for tomorrow and today's block is started regardless of the time of day.
test('new user: task, plan around a meeting, timer and review', async ({ page, isMobile }) => {
  const email = `e2e-${Date.now()}-${isMobile ? 'm' : 'd'}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Playwright Tester');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a long password');
  await page.getByLabel('Time zone').selectOption('UTC');
  await page.getByRole('button', { name: 'Create account' }).click();

  // New accounts land on Tasks with the new-task form open.
  const form = page.getByRole('dialog', { name: 'New task' });
  await expect(form).toBeVisible();
  await form.getByLabel('Title').fill('Write the launch post');
  await form.getByRole('button', { name: '60m' }).click();
  await form.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByRole('heading', { name: 'Write the launch post' })).toBeVisible();
  await expect(page.getByText('not enough finished tasks yet')).toBeVisible();

  // Tomorrow: add a meeting, then let Plan fill the morning around it.
  await nav(page, isMobile).getByRole('link', { name: 'Day' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByRole('heading', { name: 'Tomorrow' })).toBeVisible();

  await page.getByRole('button', { name: 'Add block' }).click();
  let dialog = page.getByRole('dialog', { name: 'Add a block' });
  await dialog.getByText('Event', { exact: true }).click();
  await dialog.getByLabel('Title').fill('Design review');
  await dialog.getByLabel('Start').fill('09:30');
  await dialog.getByLabel('End').fill('10:00');
  await dialog.getByRole('button', { name: 'Add block' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: /^Design review, 09:30 to 10:00/ })).toBeVisible();

  // A second event in the same slot is refused with the reason.
  await page.getByRole('button', { name: 'Add block' }).click();
  dialog = page.getByRole('dialog', { name: 'Add a block' });
  await dialog.getByText('Event', { exact: true }).click();
  await dialog.getByLabel('Title').fill('Double booked');
  await dialog.getByLabel('Start').fill('09:45');
  await dialog.getByLabel('End').fill('10:15');
  await dialog.getByRole('button', { name: 'Add block' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'That overlaps "Design review" (09:30–10:00).',
  );
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: /Plan tomorrow/ }).click();
  const plan = page.getByRole('dialog', { name: 'Plan tomorrow' });
  const proposals = plan.getByRole('list', { name: 'Proposed blocks' });
  // With splitting on, 25 minutes fit before the meeting and the rest after it.
  await expect(proposals).toContainText('09:00–09:25');
  await expect(proposals).toContainText('10:05–10:40');
  // In one piece, the hour goes after the meeting (plus the 5-minute buffer).
  await plan.getByLabel('Split long tasks across gaps').uncheck();
  await expect(proposals).toContainText('10:05–11:05');
  await expect(proposals).toContainText('Write the launch post');
  await plan.getByRole('button', { name: 'Add 1 block' }).click();
  await expect(plan).toBeHidden();
  const planned = page.getByRole('button', { name: /^Write the launch post, 10:05 to 11:05/ });
  await expect(planned).toBeVisible();

  // Future blocks can be skipped but not started.
  await planned.click();
  const panel = page.getByRole('region', { name: 'Selected block' });
  await expect(panel.getByRole('button', { name: 'Start' })).toHaveCount(0);
  await expect(panel.getByText('planned by Dayblock')).toBeVisible();

  // Today: block out time for the task and run it with the timer.
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await page.getByRole('button', { name: 'Add block' }).click();
  dialog = page.getByRole('dialog', { name: 'Add a block' });
  await dialog
    .getByRole('combobox', { name: 'Task' })
    .selectOption({ label: 'Write the launch post' });
  await dialog.getByLabel('Start').fill('00:00');
  await dialog.getByLabel('End').fill('00:45');
  await dialog.getByRole('button', { name: 'Add block' }).click();
  await expect(dialog).toBeHidden();

  const today = page.getByRole('region', { name: 'Selected block' });
  await today.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Working on Write the launch post')).toBeVisible();
  await today.getByRole('button', { name: 'Finish' }).click();
  await today.getByLabel('Minutes worked').fill('70');
  await today.getByLabel('The task is finished').check();
  await today.getByRole('button', { name: 'Log 1h 10m' }).click();
  await expect(today.getByText('Logged 1h 10m')).toBeVisible();
  await expect(page.getByText('Working on')).toHaveCount(0);

  // Finishing the task removed tomorrow's planned block and fed calibration.
  await nav(page, isMobile).getByRole('link', { name: 'Tasks' }).click();
  await expect(page.getByText('No open tasks')).toBeVisible();
  await page.getByRole('tab', { name: 'Done' }).click();
  await expect(page.getByText('logged 1h 10m')).toBeVisible();

  await nav(page, isMobile).getByRole('link', { name: 'Review' }).click();
  await expect(page.getByRole('heading', { name: 'Review: Today' })).toBeVisible();
  await expect(page.getByText('Write the launch post')).toBeVisible();
  await expect(page.getByText('took longer')).toBeVisible();

  await nav(page, isMobile).getByRole('link', { name: 'Insights' }).click();
  await expect(page.getByText('Learning… 1 of 3 tasks')).toBeVisible();
});
