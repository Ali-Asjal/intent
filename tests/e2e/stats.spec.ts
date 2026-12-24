import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sessionListSchema } from '../../src/contracts/sessions';
import { continueAsGuest, finish, raiseDock, timerOnly } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Sidebar' });
const bars = (page: Page) => page.getByRole('list', { name: 'Focused time' }).getByRole('button');
const summary = (page: Page) => page.getByRole('region', { name: 'Summary' });
/** The value beside a name in the summary. */
const total = (page: Page, name: string) =>
  summary(page).locator('dl > div', { hasText: name }).locator('dd');

test('tags on goals and sessions split the time, and filter it', async ({ page }) => {
  await continueAsGuest(page);
  await page.goto('/goals');
  await page.getByRole('button', { name: 'New goal' }).click();
  const form = page.getByRole('form', { name: 'New goal' });
  await form.getByLabel('Title').fill('Learn piano');
  await form.getByLabel('Your own tag').fill('Music');
  await form.getByRole('button', { name: 'Create goal' }).click();
  const goal = page.getByRole('article', { name: 'Learn piano' });
  await expect(goal).toContainText('Music');

  await goal.getByRole('button', { name: 'Start session for Learn piano' }).click();
  await timerOnly(page);
  await finish(page);

  // Without a goal the session has a tag of its own. With one, the goal's counts.
  await raiseDock(page);
  await page
    .getByRole('region', { name: 'Focus session' })
    .getByRole('button', { name: 'Start session' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  await dialog.getByLabel('What are you working on?').fill('Read chapter 3');
  await dialog.getByLabel('Goal').selectOption('Learn piano');
  await expect(dialog.getByLabel('Your own tag')).toHaveCount(0);
  await expect(dialog).toContainText('Counts as Music.');
  await dialog.getByLabel('Goal').selectOption('');
  await dialog.getByRole('button', { name: 'Academics' }).click();
  await timerOnly(page);
  await finish(page);

  await page.goto('/sessions?view=stats');
  const split = page.getByRole('list', { name: 'Time by tag' });
  await expect(split).toContainText('Music');
  await expect(split).toContainText('Academics');
  await expect(total(page, 'Completed sessions')).toHaveText('2');

  await sidebar(page).getByRole('button', { name: 'Academics' }).click();
  await expect(split).not.toContainText('Music');
  await expect(total(page, 'Completed sessions')).toHaveText('1');
  await page.getByRole('button', { name: 'Goals', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Time by goal' })).toContainText('No goal');

  await page.goto('/settings/history');
  const log = page.getByRole('list', { name: 'Completed sessions' });
  await expect(log).toContainText('Learn piano');
  await sidebar(page).getByRole('button', { name: 'Academics' }).click();
  await expect(log).toContainText('Read chapter 3');
  await expect(log).not.toContainText('Learn piano');

  // Changed afterwards, from the log.
  await log.getByRole('button', { name: /^Read chapter 3/ }).click();
  const details = page.getByRole('dialog', { name: 'Read chapter 3' });
  await details.getByRole('button', { name: 'Personal' }).click();
  await details.getByRole('button', { name: 'Save changes' }).click();
  // The filter's last session has gone, so everything shows again.
  await expect(sidebar(page).getByRole('button', { name: 'All tags' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(log).toContainText('Personal');
  await expect(log).toContainText('Learn piano');
});

test('the calendar leads the stats', async ({ page }) => {
  await continueAsGuest(page, { week: true });
  await page.goto('/sessions?view=stats');
  const main = page.getByRole('main');
  const frame = (name: string) => main.getByRole('button', { name, exact: true });
  const calendar = page.getByRole('group', { name: 'Days with focus' });
  const chosen = calendar.locator('[aria-pressed="true"]');
  await expect(summary(page)).toContainText('focused this week');
  await expect(bars(page)).toHaveCount(7);
  await expect(chosen).toHaveCount(7);

  // The sample work was last week and this one, which may have begun in another month.
  const worked = calendar.getByRole('button', { name: /focused$/ });
  await expect(calendar.getByRole('button').first()).toBeVisible();
  if ((await worked.count()) === 0) {
    await calendar.getByRole('button', { name: 'Show the month before' }).click();
  }
  await worked.first().click();
  await expect(chosen).toHaveCount(1);
  await expect(bars(page)).toHaveCount(24);
  await expect(total(page, 'Completed sessions')).toHaveText('1');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The other stretches are those around the day that was picked.
  await frame('Week').click();
  await expect(bars(page)).toHaveCount(7);
  await expect(bars(page).filter({ has: page.locator('[style*="background"]') })).not.toHaveCount(
    0,
  );

  // One bar is in the tab order, and the arrows move along the rest.
  await bars(page).first().focus();
  await page.keyboard.press('End');
  await expect(bars(page).last()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(bars(page).nth(5)).toBeFocused();

  // For a month, turning the calendar turns the page with it.
  await frame('Month').click();
  await calendar.getByRole('button', { name: 'Show the month before' }).click();
  await expect(summary(page)).toContainText('focused that month');
  await main.getByRole('button', { name: 'Back to today' }).click();
  await expect(summary(page)).toContainText('focused this month');
  await expect(main.getByRole('button', { name: 'Back to today' })).toHaveCount(0);

  await frame('All time').click();
  await expect(bars(page)).toHaveCount(6);
  const bests = page.getByRole('list', { name: 'Personal bests' });
  await bests.getByRole('button', { name: /^Best day/ }).click();
  await expect(bars(page)).toHaveCount(24);
  await expect(chosen).toHaveCount(1);
  await bests.getByRole('button', { name: /^Longest session/ }).click();
  await expect(page.getByRole('dialog', { name: 'Portfolio project' })).toBeVisible();
});

test('the history can be narrowed to a range of dates', async ({ page }) => {
  await continueAsGuest(page, { week: true });
  await page.goto('/settings/history');
  const entries = page
    .getByRole('list', { name: 'Completed sessions' })
    .getByRole('button', { name: /^Portfolio project/ });
  await expect(entries).not.toHaveCount(0);
  const everything = await entries.count();
  const filters = sidebar(page);
  const allTime = filters.getByRole('button', { name: 'All time' });
  await expect(allTime).toHaveAttribute('aria-pressed', 'true');

  // From the first day of the sample to itself: one session, whichever way round it is typed.
  const { sessions } = sessionListSchema.parse(
    await (await page.request.get('/api/v1/sessions')).json(),
  );
  const day = (index: number) => sessions.at(index)?.startedAt.slice(0, 10) ?? '';
  await filters.getByLabel('From').fill(day(-1));
  await filters.getByLabel('To', { exact: true }).fill(day(-1));
  await expect(entries).toHaveCount(1);
  await expect(allTime).toHaveAttribute('aria-pressed', 'false');
  await filters.getByLabel('From').fill(day(0));
  await expect(entries).toHaveCount(everything);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await filters.getByLabel('From').fill('2020-01-01');
  await filters.getByLabel('To', { exact: true }).fill('2020-01-02');
  await expect(page.getByRole('main')).toContainText('No completed sessions on these dates.');
  await filters.getByRole('button', { name: 'Clear dates' }).click();
  await expect(entries).toHaveCount(everything);
});
