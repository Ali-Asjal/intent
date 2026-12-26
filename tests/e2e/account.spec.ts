import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest } from './guest';
import { linkTo } from './mail';

test.use({ storageState: { cookies: [], origins: [] } });

const password = 'only for these tests';
const newEmail = () => `${crypto.randomUUID()}@example.test`;

const connected = (page: Page) => page.getByRole('region', { name: 'Connected accounts' });
const field = (page: Page, name: string) =>
  connected(page).getByRole('textbox', { name, exact: true });
const violations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations;

test('a guest keeps their work by creating an account', async ({ page }) => {
  await continueAsGuest(page);
  const goal = { title: 'Learn to sail' };
  expect((await page.request.post('/api/v1/goals', { data: goal })).status()).toBe(201);
  await page.goto('/settings');
  await expect(connected(page)).toContainText('Guest accounts are deleted after a day');
  await expect(connected(page).getByRole('button', { name: /Continue with/ })).toHaveCount(2);
  expect(await violations(page)).toEqual([]);

  const email = newEmail();
  await field(page, 'Name').fill('Ada Lovelace');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await field(page, 'Password').press('Enter');
  await expect(page.getByRole('heading', { name: 'Check your mail' })).toBeFocused();

  await page.goto(await linkTo(email, 'Keep your Intent account'));
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Keep this account' }).click();
  await expect(page.getByRole('heading', { name: 'Account created' })).toBeFocused();
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await expect(page).toHaveURL('/home');
  await page.getByRole('link', { name: 'Goals', exact: true }).click();
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(sidebar).toContainText('Ada Lovelace');

  await expect(page.getByRole('main').getByText(goal.title).first()).toBeVisible();
  await page.goto('/settings');
  // Its only way in, which therefore can't be removed.
  await expect(connected(page)).toContainText('Your only way to sign in can’t be removed.');
  await expect(connected(page).getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await expect(connected(page).getByRole('button', { name: /^Connect/ })).toHaveCount(2);
  expect(await violations(page)).toEqual([]);

  expect((await page.request.delete('/api/v1/account')).status()).toBe(204);
});

for (const { name, site } of [
  { name: 'Google', site: 'https://accounts.google.com' },
  { name: 'GitHub', site: 'https://github.com' },
]) {
  test(`a guest who turns back at ${name} is still a guest`, async ({ page }) => {
    // Stands in for the other site, which these tests never reach.
    await page.route(`${site}/**`, (route) => route.fulfill({ body: 'Who are you?' }));
    await continueAsGuest(page);
    await page.goto('/settings');
    await connected(page)
      .getByRole('button', { name: `Continue with ${name}` })
      .click();
    await page.waitForURL(`${site}/**`);
    const asked = new URL(page.url()).searchParams;

    const answer = new URLSearchParams({ error: 'access_denied', state: asked.get('state') ?? '' });
    await page.goto(`${asked.get('redirect_uri') ?? ''}?${answer.toString()}`);

    await expect(page).toHaveURL(/\/settings\?error=access_denied/);
    await expect(connected(page).getByRole('alert')).toHaveText('Connecting was cancelled.');
    await expect(connected(page)).toContainText('Guest accounts are deleted after a day');
  });
}

/** An account with an address and password, signed in without going through the start page. */
async function createMember(page: Page, origin: string) {
  const email = newEmail();
  const headers = { origin };
  const data = { name: 'Ada', email, password };
  expect((await page.request.post('/api/auth/sign-up/email', { headers, data })).ok()).toBe(true);
  const link = new URL(await linkTo(email, 'Confirm'));
  const token = new URLSearchParams(link.hash.slice(1)).get('token') ?? '';
  const confirmed = await page.request.get('/api/auth/verify-email', { params: { token } });
  expect(confirmed.ok()).toBe(true);
  const signIn = { headers, data: { email, password } };
  expect((await page.request.post('/api/auth/sign-in/email', signIn)).ok()).toBe(true);
}

// Connecting a real Google or GitHub account needs those sites, so what the account has is made up
// here. The server's side of it is in the integration tests.
test('one of several ways to sign in can be removed, but not the last', async ({
  page,
  baseURL,
}) => {
  await createMember(page, baseURL ?? '');
  let linked = ['google', 'github'];
  await page.route('**/api/v1/account/sign-in-methods**', async (route) => {
    if (route.request().method() === 'DELETE') {
      const removed = route.request().url().split('/').at(-1);
      linked = linked.filter((method) => method !== removed);
      await route.fulfill({ status: 204 });
      return;
    }
    const methods = ['google', 'github', 'password'].map((method) => ({
      method,
      linked: linked.includes(method),
      available: true,
      removable: linked.includes(method) && linked.length > 1,
    }));
    await route.fulfill({ json: { email: 'ada@example.test', methods } });
  });
  await page.goto('/settings');
  const remove = (name: string) => connected(page).getByRole('button', { name: `Remove ${name}` });
  await expect(remove('GitHub')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await remove('GitHub').press('Enter');

  await expect(connected(page).getByRole('button', { name: 'Connect GitHub' })).toBeVisible();
  await expect(remove('Google')).toHaveCount(0);
  await expect(connected(page)).toContainText('Your only way to sign in can’t be removed.');
  expect((await page.request.delete('/api/v1/account')).status()).toBe(204);
});

test('the server refuses to remove the only way to sign in', async ({ page, baseURL }) => {
  await createMember(page, baseURL ?? '');
  await page.goto('/settings');
  await expect(connected(page)).toContainText('Your only way to sign in can’t be removed.');

  const headers = { origin: baseURL ?? '' };
  const response = await page.request.delete('/api/v1/account/sign-in-methods/password', {
    headers,
  });

  expect(response.status()).toBe(409);
  expect((await page.request.delete('/api/v1/account')).status()).toBe(204);
});
