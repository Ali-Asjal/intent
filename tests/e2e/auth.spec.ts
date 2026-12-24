import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

test('the app is only open to signed-in visitors', async ({ page }) => {
  for (const path of ['/today', '/goals', '/sessions']) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
  }
  expect((await page.request.get('/api/v1/goals')).status()).toBe(401);
});

const password = 'only for these tests';
const newEmail = () => `${crypto.randomUUID()}@example.test`;

const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const submit = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const violations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations;

async function createAccount(page: Page, email: string) {
  await page.goto('/');
  await tab(page, 'Create account').click();
  await field(page, 'Name').fill('Ada Lovelace');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await submit(page, 'Create account').click();
  await expect(page).toHaveURL('/today', { timeout: 15_000 });
}

/** Unlike guests, accounts are not cleaned up by themselves. */
async function deleteAccount(page: Page) {
  expect((await page.request.delete('/api/v1/account')).status()).toBe(204);
}

test('the sign-in page has no accessibility violations', async ({ page }) => {
  await page.goto('/');
  expect(await violations(page)).toEqual([]);

  await tab(page, 'Create account').click();
  await submit(page, 'Create account').click();
  await expect(page.getByText('Enter your name.')).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test('an account made with an email address opens on another device', async ({ page, browser }) => {
  const email = newEmail();
  await createAccount(page, email);
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toContainText('Ada Lovelace');
  const goal = { title: 'Learn to sail' };
  expect((await page.request.post('/api/v1/goals', { data: goal })).status()).toBe(201);

  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const device = await other.newPage();
  await device.goto('/');
  await field(device, 'Email').fill(email);
  await field(device, 'Password').fill(password);
  await field(device, 'Password').press('Enter');
  await expect(device).toHaveURL('/today', { timeout: 15_000 });
  await device.goto('/goals');
  await expect(device.getByText(goal.title).first()).toBeVisible();

  // Someone else on the first device sees none of it.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');
  await createAccount(page, newEmail());
  await page.goto('/goals');
  await expect(page.getByRole('main').getByText(/^Loading/)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(goal.title)).toHaveCount(0);

  await deleteAccount(page);
  await deleteAccount(device);
  await other.close();
});

test('the form says what to put right, and keeps what was typed', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/auth/')) requests.push(request.url());
  });
  await page.goto('/');
  await submit(page, 'Sign in').click();
  await expect(field(page, 'Email')).toBeFocused();
  await expect(field(page, 'Email')).toHaveAccessibleDescription('Enter your email address.');
  await expect(field(page, 'Password')).toHaveAccessibleDescription('Enter your password.');

  await field(page, 'Email').fill('ada@');
  await expect(page.getByText('Enter your email address.')).toHaveCount(0);

  // By keyboard, as tabs are.
  await tab(page, 'Sign in').press('ArrowRight');
  await expect(tab(page, 'Create account')).toBeFocused();
  await expect(field(page, 'Email')).toHaveValue('ada@');
  await expect(page.getByText('Enter your password.')).toHaveCount(0);
  await field(page, 'Name').fill('Ada');
  await field(page, 'Password').fill('short');
  await field(page, 'Password').press('Enter');
  await expect(field(page, 'Email')).toBeFocused();
  await expect(field(page, 'Email')).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page, 'Password')).toHaveAccessibleDescription('Use at least 8 characters.');
  await expect(field(page, 'Name')).toHaveAttribute('aria-invalid', 'false');

  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(field(page, 'Password')).toHaveAttribute('type', 'text');
  await expect(field(page, 'Password')).toHaveValue('short');
  expect(requests).toEqual([]);
});

test('a wrong password and a taken address are explained', async ({ page }) => {
  const email = newEmail();
  await createAccount(page, email);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');

  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill('not the password');
  await submit(page, 'Sign in').click();
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText('That email and password don’t match');
  await expect(field(page, 'Password')).toBeFocused();

  await tab(page, 'Create account').click();
  await expect(alert).toHaveCount(0);
  await field(page, 'Name').fill('Eve');
  await submit(page, 'Create account').click();
  await expect(field(page, 'Email')).toBeFocused();
  await expect(field(page, 'Email')).toHaveAccessibleDescription(
    'This email already has an account. Sign in instead.',
  );

  await tab(page, 'Sign in').click();
  await field(page, 'Password').fill(password);
  await submit(page, 'Sign in').click();
  await expect(page).toHaveURL('/today', { timeout: 15_000 });
  await deleteAccount(page);
});

for (const { name, site, id } of [
  { name: 'Google', site: 'https://accounts.google.com', id: 'google' },
  { name: 'GitHub', site: 'https://github.com', id: 'github' },
]) {
  test(`${name} is asked who someone is, and can send them back without an answer`, async ({
    page,
    baseURL,
  }) => {
    // Stands in for the other site, which these tests never reach.
    await page.route(`${site}/**`, (route) => route.fulfill({ body: 'Who are you?' }));
    await page.goto('/');
    await page.getByRole('button', { name: `Continue with ${name}` }).click();
    await page.waitForURL(`${site}/**`);
    const asked = new URL(page.url()).searchParams;
    expect(asked.get('client_id')).toBe(`${id}-test-id`);
    const back = asked.get('redirect_uri') ?? '';
    expect(back).toBe(`${baseURL ?? ''}/api/auth/callback/${id}`);

    const answer = new URLSearchParams({ error: 'access_denied', state: asked.get('state') ?? '' });
    await page.goto(`${back}?${answer.toString()}`);
    await expect(page).toHaveURL('/?error=access_denied');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Signing in was cancelled.');
    await expect(page.getByRole('button', { name: `Continue with ${name}` })).toBeEnabled();
  });
}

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
