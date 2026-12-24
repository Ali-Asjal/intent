import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { column, drag, pointAt } from './calendar-page';
import { chooseView, continueAsGuest, finish, raiseDock, timerOnly } from './guest';

// How plans, sessions and goals affect one another.

test.use({ storageState: { cookies: [], origins: [] } });

const dock = (page: Page) => page.getByRole('region', { name: 'Focus session' });
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Sidebar' });
const blockNamed = (page: Page, title: string) =>
  page.getByRole('main').getByRole('button', { name: new RegExp(`^${title},`) });
const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [
    id,
    nodes[0]?.html,
  ]);

/** Adds an hour of deep work that is under way, on the real clock that sessions go by. */
async function planNow(page: Page, title: string) {
  const now = new Date();
  const start = Math.min(now.getHours() * 60 + now.getMinutes(), 23 * 60);
  const time = [Math.floor(start / 60), start % 60].map((one) => String(one).padStart(2, '0'));
  await sidebar(page).getByRole('button', { name: 'New block' }).click();
  const form = page.getByRole('dialog', { name: 'New block' });
  await form.getByLabel('Type').selectOption('DEEP_WORK');
  await form.getByLabel('Title').fill(title);
  await form.getByLabel('Time').fill(time.join(':'));
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
}

test('a plan is started from the start dialog, and shows the work done on it', async ({ page }) => {
  await continueAsGuest(page);
  await planNow(page, 'API routes');
  await expect(dock(page)).toContainText('of 1h planned');
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  await page
    .getByRole('region', { name: 'Planned today' })
    .getByRole('button', { name: /^API routes/ })
    .click();
  await timerOnly(page);

  const view = page.getByRole('dialog', { name: 'API routes' });
  await expect(view).toContainText('left');
  await expect(page).toHaveTitle(/left · API routes$/);
  await finish(page);
  await expect(page).toHaveTitle('Today · Intent');
  await expect(dock(page).getByRole('button', { name: 'Start session' })).toBeFocused();

  const block = blockNamed(page, 'API routes');
  await expect(block).toHaveCount(1);
  await expect(block).toHaveAccessibleName(/^API routes, <1m of 1h, .*, worked$/);
  await expect(page.getByTestId('worked')).toHaveCount(1);
  expect(await violations(page)).toEqual([]);

  await block.click();
  await expect(page.getByRole('dialog', { name: 'API routes' })).toContainText('Worked <1m of 1h');
});

test('finishing work on a milestone can complete it, and the goal shows the time', async ({
  page,
}) => {
  await continueAsGuest(page);
  await page.goto('/goals');
  await page.getByRole('button', { name: 'Start session: Put it online' }).click();
  await timerOnly(page);
  await page.getByRole('button', { name: 'Finish session' }).click();
  const wrapUp = page.getByRole('dialog', { name: 'Session finished' });
  await expect(wrapUp).toContainText('Put it online');
  expect(await violations(page)).toEqual([]);
  await wrapUp.getByLabel('Mark “Put it online” complete').check();
  await wrapUp.getByLabel('How did it go?').fill('It is live');
  await wrapUp.getByRole('button', { name: 'Done' }).click();

  await expect(page.getByRole('checkbox', { name: /Put it online/ })).toBeChecked();
  await expect(page.getByRole('article', { name: 'Ship a portfolio project' })).toContainText(
    'Focused <1m this week, <1m in total',
  );
  await page.goto('/settings/history');
  await expect(page.getByRole('list', { name: 'Completed sessions' })).toContainText('It is live');
});

test('the start dialog lists what is planned today first', async ({ page }) => {
  await continueAsGuest(page);
  await planNow(page, 'API routes');
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  await dialog.getByLabel('Goal').selectOption({ label: 'Run a 10K' });
  await expect(dialog.getByLabel('Milestone')).toContainText('Run 5 km without stopping');
  expect(await violations(page)).toEqual([]);

  const planned = dialog.getByRole('region', { name: 'Planned today' });
  await planned.getByRole('button', { name: /^API routes/ }).click();
  await timerOnly(page);
  await expect(page.getByRole('dialog', { name: 'API routes' })).toBeVisible();
});

test('a session can be put on its block afterwards', async ({ page }) => {
  await continueAsGuest(page);
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  await dialog.getByLabel('What are you working on?').fill('Forgot to link');
  await timerOnly(page);
  await finish(page);
  await planNow(page, 'API routes');
  await expect(blockNamed(page, 'API routes')).not.toHaveAccessibleName(/worked/);

  await blockNamed(page, 'Forgot to link').click();
  const details = page.getByRole('dialog', { name: 'Forgot to link' });
  const choice = details.getByLabel('Planned block');
  await choice.selectOption({ index: 1 });
  await details.getByRole('button', { name: 'Save changes' }).click();
  await expect(blockNamed(page, 'API routes')).toHaveAccessibleName(/<1m of 1h, .*, worked$/);
  await expect(blockNamed(page, 'Forgot to link')).toHaveCount(0);
});

test.describe('on a fixed day', () => {
  // 22 December 2026 is a Tuesday.
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T09:30:00'));
    await continueAsGuest(page);
    await expect(page.getByRole('heading', { level: 1, name: /\d/ })).toBeVisible();
  });

  test('work that was not done is marked as missed, and can move', async ({ page }) => {
    await expect(page.getByText('Nothing planned yet.')).toBeVisible();
    const day = column(page, 'Tue 22 Dec');
    // The hours before now start out of view.
    await page
      .getByRole('main')
      .locator('.overflow-auto')
      .first()
      .evaluate((element) => {
        element.scrollTop = 0;
      });
    const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
    for (const [kind, title, hour] of [
      ['Event', 'Breakfast', 7],
      ['Deep work', 'Review', 8],
    ] as const) {
      await drag(page, await pointAt(day, hour + 0.1), await pointAt(day, hour + 0.9));
      await quickAdd.getByRole('button', { name: kind }).click();
      await quickAdd.getByLabel('Title').fill(title);
      await page.keyboard.press('Enter');
    }
    const missed = blockNamed(page, 'Review');
    await expect(missed).toHaveAccessibleName(/^Review, Missed, /);
    await expect(missed).toContainText('Missed');
    await expect(blockNamed(page, 'Breakfast')).not.toHaveAccessibleName(/Missed/);
    expect(await violations(page)).toEqual([]);

    await page.getByRole('link', { name: 'Sessions' }).click();
    await page.getByRole('button', { name: 'Stats' }).click();
    await expect(page.getByRole('main')).toContainText('1 block');
    await page.getByRole('link', { name: 'Calendar' }).click();

    await missed.click();
    await page.getByRole('button', { name: 'Move to later today' }).click();
    await expect(missed).toContainText('10:00 – 11:00');
    await expect(missed).not.toHaveAccessibleName(/Missed/);
  });

  test('deep work can take a goal in quick add, and the type is remembered', async ({ page }) => {
    const day = column(page, 'Tue 22 Dec');
    const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
    await drag(page, await pointAt(day, 10), await pointAt(day, 11));
    await quickAdd.getByRole('button', { name: 'Deep work' }).click();
    await quickAdd.getByLabel('Goal').selectOption('Ship a portfolio project');
    await quickAdd.getByLabel('Milestone').selectOption('Put it online');
    await expect(quickAdd.getByLabel('Title')).toHaveValue('Put it online');
    await quickAdd.getByRole('button', { name: 'Save' }).click();
    await expect(blockNamed(page, 'Put it online')).toHaveClass(/bg-goal-indigo/);

    await drag(page, await pointAt(day, 13), await pointAt(day, 14));
    await expect(quickAdd.getByRole('button', { name: 'Deep work' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('an unscheduled milestone can be dragged onto the calendar', async ({ page }) => {
    const list = sidebar(page).getByRole('list', { name: 'Unscheduled milestones' });
    const item = list.getByText('Run 5 km without stopping');
    const from = await item.boundingBox();
    if (!from) throw new Error('No milestone');
    const day = column(page, 'Tue 22 Dec');
    await drag(page, { x: from.x + 20, y: from.y + 8 }, await pointAt(day, 11));
    await expect(blockNamed(page, 'Run 5 km without stopping')).toContainText('11:00 – 12:00');
    await expect(item).toHaveCount(0);

    await page.getByRole('link', { name: 'Goals' }).click();
    await expect(page.getByRole('article', { name: 'Run a 10K' })).toContainText(
      'Planned Tue 22 Dec, 11:00',
    );
    await page.getByRole('link', { name: 'Calendar' }).click();
    await blockNamed(page, 'Run 5 km without stopping').click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(item).toBeVisible();
  });

  test('a weekly repeat can fall on several days', async ({ page }) => {
    await sidebar(page).getByRole('button', { name: 'New block' }).click();
    const form = page.getByRole('dialog', { name: 'New block' });
    await form.getByLabel('Title').fill('Practise');
    await form.getByLabel('Repeat', { exact: true }).selectOption('weekly');
    const days = form.getByRole('group', { name: 'Repeat on' });
    await expect(days.getByRole('button', { name: 'Tuesday' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await days.getByRole('button', { name: 'Thursday' }).click();
    await days.getByRole('button', { name: 'Saturday' }).click();
    expect(await violations(page)).toEqual([]);
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await chooseView(page, 'Week');
    await expect(blockNamed(page, 'Practise')).toHaveCount(3);
    await page.reload();
    await expect(blockNamed(page, 'Practise')).toHaveCount(3);
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test('a new guest finds a week with work done, missed and planned', async ({ page }) => {
      await continueAsGuest(page, { week: true });
      await chooseView(page, 'Week');
      await page.getByRole('button', { name: 'Previous week' }).click();
      const blocks = blockNamed(page, 'Portfolio project');
      await expect(blocks).toHaveCount(5);
      await expect(blocks.filter({ hasText: ' of 1h 30m' })).not.toHaveCount(0);
      expect(await violations(page)).toEqual([]);

      for (const [path, text] of [
        ['/sessions', 'Portfolio project'],
        ['/sessions?view=stats', 'focused this week'],
        ['/settings/history', 'Portfolio project'],
        ['/goals', 'Portfolio project'],
      ] as const) {
        await page.goto(path);
        await expect(page.getByRole('main')).toContainText(text, {
          ignoreCase: true,
        });
        await page.waitForLoadState('networkidle');
        expect(await violations(page)).toEqual([]);
      }
    });
  });
}
