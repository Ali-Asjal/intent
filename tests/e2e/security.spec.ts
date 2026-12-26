import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest, finish, timerOnly } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

/** Collects what the content security policy stops, on every page from now on. */
async function watchPolicy(page: Page) {
  const blocked: string[] = [];
  await page.exposeFunction('reportBlocked', (what: string) => blocked.push(what));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { reportBlocked: (what: string) => void }).reportBlocked;
      report(`${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile}`);
    });
  });
  return blocked;
}

test('the content security policy lets every page work and stops the rest', async ({ page }) => {
  const blocked = await watchPolicy(page);
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));

  const response = await page.goto('/');
  const headers = response?.headers() ?? {};
  const policy = headers['content-security-policy'] ?? '';
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(policy).not.toContain('unsafe-eval');
  expect(headers['permissions-policy']).toContain('camera=(self), microphone=()');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');

  // The parts that add styles of their own: menus, cards, dialogs and dragging.
  await continueAsGuest(page, { week: true });
  await page.getByRole('button', { name: 'New block' }).click();
  await page.keyboard.press('Escape');
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Sessions' })
    .click();
  for (const path of [
    '/home',
    '/goals',
    '/sessions',
    '/settings',
    '/today',
    '/forgot-password',
    '/privacy',
    '/nowhere',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await page.goto('/goals');
  await page.getByRole('button', { name: 'Start session: Put it online' }).click();
  await timerOnly(page);
  await finish(page);
  expect(blocked).toEqual([]);
  expect(failures).toEqual([]);

  // A script that didn't come from the server does nothing.
  await page.evaluate(() => {
    const holder = document.createElement('div');
    holder.innerHTML = '<img src="x" onerror="document.title = \'taken over\'">';
    document.body.append(holder);
  });
  await expect.poll(() => blocked.join()).toContain('script-src');
  await expect(page).not.toHaveTitle('taken over');
});

test('an address with nothing at it says so', async ({ page }) => {
  const response = await page.goto('/nowhere');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'Go to the start' }).click();
  await expect(page).toHaveURL('/');
});

test('everything can be exported, and the account deleted', async ({ page }) => {
  await continueAsGuest(page);
  await page.goto('/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export everything' }).click();
  expect((await download).suggestedFilename()).toBe('intent-data.json');

  await page.getByRole('button', { name: 'Delete account and all data' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(dialog.getByRole('button', { name: 'Keep my account' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Delete account and all data' }).click();
  await dialog.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeVisible();
  await page.goto('/today');
  await expect(page).toHaveURL('/');
});

test('the icon and share image are there', async ({ page }) => {
  await page.goto('/');
  for (const selector of [
    'link[rel="icon"]',
    'link[rel="apple-touch-icon"]',
    'meta[property="og:image"]',
  ]) {
    const element = page.locator(selector).first();
    const address = (await element.getAttribute('href')) ?? (await element.getAttribute('content'));
    const { pathname, search } = new URL(address ?? '', page.url());
    const response = await page.request.get(`${pathname}${search}`);
    expect(response.status(), selector).toBe(200);
    expect(response.headers()['content-type'], selector).toContain('image/');
  }
});
