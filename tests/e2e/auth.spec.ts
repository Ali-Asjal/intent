import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest } from './guest';
import { linkTo } from './mail';

test.use({ storageState: { cookies: [], origins: [] } });

test('the app is only open to signed-in visitors', async ({ page }) => {
  for (const path of ['/home', '/today', '/goals', '/sessions']) {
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

async function signUp(page: Page, email: string) {
  await page.goto('/');
  await tab(page, 'Create account').click();
  await field(page, 'Name').fill('Ada Lovelace');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await submit(page, 'Create account').click();
  await expect(page.getByRole('heading', { name: 'Check your mail' })).toBeFocused();
}

async function signIn(page: Page, email: string, secret = password) {
  await page.goto('/');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(secret);
  await field(page, 'Password').press('Enter');
}

async function createAccount(page: Page, email: string) {
  await signUp(page, email);
  await page.goto(await linkTo(email, 'Confirm'));
  await submit(page, 'Confirm email address').click();
  await expect(page.getByRole('heading', { name: 'Address confirmed' })).toBeFocused();
  await signIn(page, email);
  await expect(page).toHaveURL('/home', { timeout: 15_000 });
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
  await page.goto('/today');
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toContainText('Ada Lovelace');
  const goal = { title: 'Learn to sail' };
  expect((await page.request.post('/api/v1/goals', { data: goal })).status()).toBe(201);

  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const device = await other.newPage();
  await signIn(device, email);
  await expect(device).toHaveURL('/home', { timeout: 15_000 });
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

test('a wrong password is explained, and a taken address only to its owner', async ({ page }) => {
  const email = newEmail();
  await createAccount(page, email);
  await page.goto('/today');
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
  await expect(page.getByRole('heading', { name: 'Check your mail' })).toBeFocused();
  expect(new URL(await linkTo(email, 'You already have', 2)).pathname).toBe('/forgot-password');

  await submit(page, 'Back to sign in').click();
  await expect(tab(page, 'Sign in')).toHaveAttribute('aria-selected', 'true');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await submit(page, 'Sign in').click();
  await expect(page).toHaveURL('/home', { timeout: 15_000 });
  await deleteAccount(page);
});

test('an address has to be confirmed first, and the message can be sent again', async ({
  page,
}) => {
  const email = newEmail();
  await signUp(page, email);
  expect(await violations(page)).toEqual([]);
  await submit(page, 'Send it again').click();
  await expect(page.getByRole('status')).toContainText('a new link is on its way');
  await linkTo(email, 'Confirm', 2);

  await signIn(page, email);
  await expect(page.getByRole('heading', { name: 'Check your mail' })).toBeFocused();
  const link = await linkTo(email, 'Confirm', 3);

  // Opening the link is not enough, because mail scanners do that.
  await page.goto(link);
  await expect(submit(page, 'Confirm email address')).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await signIn(page, email);
  await expect(page.getByRole('heading', { name: 'Check your mail' })).toBeFocused();

  await page.goto(`${link}broken`);
  await submit(page, 'Confirm email address').click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('This link has expired');

  await page.goto(link);
  await submit(page, 'Confirm email address').click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await submit(page, 'Sign in').click();
  await expect(page).toHaveURL('/home', { timeout: 15_000 });
  await deleteAccount(page);
});

test('a forgotten password can be replaced, which signs out everywhere', async ({
  page,
  browser,
}) => {
  const email = newEmail();
  await createAccount(page, email);

  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const device = await other.newPage();
  const requests: string[] = [];
  device.on('request', (request) => requests.push(request.url()));
  await device.goto('/');
  await device.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(device).toHaveURL('/forgot-password');
  await submit(device, 'Send a link').click();
  await expect(field(device, 'Email')).toBeFocused();
  await expect(field(device, 'Email')).toHaveAccessibleDescription('Enter your email address.');
  expect(await violations(device)).toEqual([]);
  await field(device, 'Email').fill(email);
  await submit(device, 'Send a link').click();
  await expect(device.getByRole('heading', { name: 'Check your mail' })).toBeFocused();

  const link = await linkTo(email, 'Choose a new password', 2);
  await device.goto(link);
  await field(device, 'New password').fill('short');
  await submit(device, 'Change password').click();
  await expect(field(device, 'New password')).toBeFocused();
  await expect(field(device, 'New password')).toHaveAccessibleDescription(
    'Use at least 8 characters.',
  );
  expect(await violations(device)).toEqual([]);
  await field(device, 'New password').fill('another one for these tests');
  await submit(device, 'Change password').click();
  await expect(device.getByRole('heading', { name: 'Password changed' })).toBeFocused();
  // Neither the token nor the address is in anything a server would log.
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get('token') ?? '';
  expect(token).not.toBe('');
  expect(requests.filter((url) => url.includes(token) || url.includes(email))).toEqual([]);

  await page.goto('/today');
  await expect(page).toHaveURL('/');

  await device.goto(link);
  await device.reload();
  await field(device, 'New password').fill('one more for these tests');
  await submit(device, 'Change password').click();
  await expect(device.getByRole('main').getByRole('alert')).toContainText('was already used');
  await expect(device.getByRole('link', { name: 'Send a new link' })).toBeVisible();

  await signIn(device, email, 'another one for these tests');
  await expect(device).toHaveURL('/home', { timeout: 15_000 });
  await deleteAccount(device);
  await other.close();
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

test('a guest whose account was deleted can continue as a new one', async ({ page }) => {
  await continueAsGuest(page);
  await deleteAccount(page);
  await continueAsGuest(page);
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toContainText('Guest');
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
