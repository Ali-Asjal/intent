import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { continueAsGuest } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

test('the app is only open to signed-in visitors', async ({ page }) => {
  for (const path of ['/today', '/goals', '/sessions']) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
  }
  expect((await page.request.get('/api/v1/goals')).status()).toBe(401);
});

test('the sign-in page has no accessibility violations', async ({ page }) => {
  await page.goto('/');

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('a guest can sign in and out', async ({ page }) => {
  await continueAsGuest(page);
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(sidebar).toContainText('Guest');
  await expect(sidebar).toContainText('Run 5 km without stopping');

  await sidebar.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/today');
  await expect(page).toHaveURL('/');
});
