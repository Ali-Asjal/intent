import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { CreateBlock } from '../../src/contracts/blocks';
import { toLocalDate } from '../../src/domain/schedule/calendar';
import { continueAsGuest, finish } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const violations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations;

async function plan(page: Page, block: CreateBlock) {
  expect((await page.request.post('/api/v1/blocks', { data: block })).status()).toBe(204);
}

test('says what is on now and what is next', async ({ page }) => {
  // 22 December 2026 is a Tuesday.
  await page.clock.setFixedTime(new Date('2026-12-22T09:30:00'));
  await continueAsGuest(page, { home: true });
  await expect(page).toHaveTitle('Home · Intent');
  await expect(page.getByRole('main')).toContainText('Tuesday 22 December');

  const date = '2026-12-22';
  await plan(page, { title: 'Write the report', date, startMinute: 540, durationMin: 90 });
  await plan(page, {
    title: 'Dentist',
    kind: 'EVENT',
    date,
    startMinute: 840,
    durationMin: 30,
  });
  await page.reload();
  const now = card(page, 'Now');
  await expect(now).toContainText('09:00 – 10:30');
  await expect(now).toContainText('Write the report');
  await expect(now).toContainText('Then at 14:00: Dentist');
  await expect(now.getByRole('button', { name: 'Start session' })).toBeEnabled();
  expect(await violations(page)).toEqual([]);

  // An event is not something to start a session on.
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00'));
  await page.reload();
  const next = card(page, 'Next today');
  await expect(next).toContainText('Dentist');
  await expect(next.getByRole('button')).toHaveCount(0);
  await next.getByRole('link', { name: 'Open calendar' }).click();
  await expect(page).toHaveURL('/today');

  await page.clock.setFixedTime(new Date('2026-12-22T18:00:00'));
  await page.goto('/home');
  await expect(card(page, 'Nothing more planned today')).toBeVisible();
});

test('starts a session on the plan and leads back to it, by keyboard', async ({ page }) => {
  await continueAsGuest(page, { home: true });
  // All day, so that it doesn't matter when this runs.
  const allDay = { date: toLocalDate(new Date()), startMinute: null, durationMin: null };
  await plan(page, { title: 'Write the report', ...allDay });
  await page.reload();

  const start = card(page, 'Today').getByRole('button', { name: 'Start session' });
  await expect(start).toBeEnabled();
  await start.press('Enter');
  await page.getByRole('button', { name: 'Start timer only' }).press('Enter');
  const focusView = page.getByRole('dialog', { name: 'Write the report' });
  await expect(focusView).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(focusView).toBeHidden();
  const running = card(page, 'In session');
  await expect(running).toContainText('Write the report');
  expect(await violations(page)).toEqual([]);
  await running.getByRole('button', { name: 'Return to session' }).press('Enter');
  await expect(focusView).toBeVisible();
  await finish(page);
  await expect(running).toHaveCount(0);
  await expect(start).toBeVisible();
});

test('helps someone with nothing planned and no goals to begin', async ({ page }) => {
  await continueAsGuest(page, { home: true });
  const goals = page.getByRole('list', { name: 'Current goals' });
  await expect(goals.getByRole('listitem')).toHaveCount(2);
  await expect(goals.getByRole('progressbar', { name: /Ship a portfolio project$/ })).toBeVisible();
  await expect(goals).toContainText('Next: Build the first working version');
  await page.getByRole('link', { name: 'All goals' }).click();
  await expect(page).toHaveURL('/goals');

  const { goals: all } = (await (await page.request.get('/api/v1/goals')).json()) as {
    goals: { id: string }[];
  };
  for (const { id } of all) await page.request.delete(`/api/v1/goals/${id}`);
  await page.goto('/home');
  const empty = card(page, 'Nothing planned today');
  await expect(page.getByText('No active goals yet.')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await empty.getByRole('button', { name: 'Start a session' }).click();
  await expect(page.getByRole('dialog', { name: 'Start a session' })).toBeVisible();
  await page.keyboard.press('Escape');
  await empty.getByRole('link', { name: 'Plan today' }).click();
  await expect(page).toHaveURL('/today');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await page.getByRole('link', { name: 'Add a goal' }).click();
  await expect(page).toHaveURL('/goals');
});

test('says when something can’t be loaded, and tries again', async ({ page }) => {
  await continueAsGuest(page, { home: true });
  const main = page.getByRole('main');
  await expect(card(page, 'Nothing planned today')).toBeVisible();

  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const lists = /\/api\/v1\/(blocks|goals)\?/;
  await page.route(lists, async (route) => {
    await held;
    await route.fulfill({ status: 500, json: { error: 'The server is resting.' } });
  });
  await page.reload();
  await expect(main.getByRole('status')).toHaveText(['Loading today…', 'Loading goals…']);
  release();

  // Shown once asking a few more times hasn't helped.
  const alerts = main.getByRole('alert');
  await expect(alerts).toHaveText(['The server is resting.', 'The server is resting.'], {
    timeout: 20_000,
  });
  // An empty day would be a wrong guess.
  await expect(card(page, 'Nothing planned today')).toHaveCount(0);
  expect(await violations(page)).toEqual([]);

  await page.unroute(lists);
  const again = main.getByRole('button', { name: 'Try again' });
  await again.last().click();
  await expect(page.getByRole('list', { name: 'Current goals' })).toBeVisible();
  await again.click();
  await expect(card(page, 'Nothing planned today')).toBeVisible();
  await expect(alerts).toHaveCount(0);
});
