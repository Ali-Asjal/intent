import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { continueAsGuest } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

test('a milestone can be added to the calendar as a repeat and removed', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T21:15:00'));
  await continueAsGuest(page);
  await page.goto('/goals');

  await page.getByRole('button', { name: 'Add to calendar: Put it online' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to calendar' });
  await expect(dialog.getByLabel('Title')).toHaveValue('Put it online');
  await expect(dialog.getByLabel('Date')).toHaveValue('2026-12-22');
  await expect(dialog.getByLabel('Time')).toHaveValue('22:00');
  await dialog.getByLabel('Repeat').selectOption('Weekly on Tuesday');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main')).toContainText('In calendar');

  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(page).toHaveURL('/today');
  const block = page.getByRole('main').getByRole('button', { name: /^Put it online,/ });
  await expect(block).toContainText('22:00 – 23:00');
  const unscheduled = page.getByRole('list', { name: 'Unscheduled' });
  await expect(unscheduled).not.toContainText('Put it online');
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(block).toHaveCount(0);
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(block).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await block.click();
  await page.getByRole('button', { name: 'Remove every repeat' }).click();
  await expect(block).toHaveCount(0);
  await expect(unscheduled).toContainText('Put it online');
});
