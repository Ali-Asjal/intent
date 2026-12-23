import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('home page loads without third-party requests', async ({ page, baseURL }) => {
  const origins = new Set<string>();
  page.on('request', (request) => origins.add(new URL(request.url()).origin));

  await page.goto('/', { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { level: 1, name: 'Intent' })).toBeVisible();
  expect([...origins]).toEqual([baseURL]);
});
