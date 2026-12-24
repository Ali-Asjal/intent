import { expect, test } from '@playwright/test';
import { column } from './calendar-page';
import { chooseView, continueAsGuest } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

test('the clock setting changes times everywhere, and is remembered', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
  await continueAsGuest(page);
  const main = page.getByRole('main');
  await expect(main.getByText('14:00', { exact: true })).toBeVisible();

  await page.goto('/settings');
  await page.getByLabel('Clock').selectOption('12');
  await page.goto('/today');
  await expect(main.getByText('2 PM', { exact: true })).toBeVisible();
  await expect(main.getByText('14:00', { exact: true })).toHaveCount(0);

  await column(page, 'Tue 22 Dec').getByRole('application').press('Enter');
  await expect(page.getByText('9:00 – 10:00 AM').last()).toBeVisible();
  await page.getByPlaceholder(/title/i).fill('Plan the week');
  await page.keyboard.press('Enter');
  await expect(main.getByRole('button', { name: /^Plan the week, 9:00 – 10:00 AM/ })).toBeVisible();

  await chooseView(page, 'Month');
  await expect(main.getByText('9:00 AM')).toBeVisible();
});

test('the hours scroll clear of the dock, and the grid still reaches the bottom', async ({
  page,
}) => {
  await continueAsGuest(page);
  for (const height of [700, 1600]) {
    await page.setViewportSize({ width: 1280, height });
    const tail = page.getByTestId('after-midnight');
    await tail.evaluate((element) => {
      element.scrollIntoView({ block: 'end' });
    });
    const dock = await page.getByRole('region', { name: 'Focus session' }).boundingBox();
    const box = await tail.boundingBox();
    if (!dock || !box) throw new Error('Not on screen');
    expect(box.y).toBeLessThanOrEqual(dock.y);
    expect(Math.abs(box.y + box.height - height)).toBeLessThanOrEqual(1);
  }
});
