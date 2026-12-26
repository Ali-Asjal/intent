import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { z } from 'zod';
import { sessionListSchema } from '../../src/contracts/sessions';
import { continueAsGuest, finish, raiseDock, timerOnly } from './guest';

// Each test starts sessions, and a guest can only run one at a time.
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  await continueAsGuest(page);
});

const dock = (page: Page) => page.getByRole('region', { name: 'Focus session' });
const focusView = (page: Page, title: string) => page.getByRole('dialog', { name: title });

async function startUnscheduled(page: Page, title: string) {
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  await dialog.getByLabel('What are you working on?').fill(title);
  await timerOnly(page);
  await expect(focusView(page, title)).toBeVisible();
}

test('a session can be started, paused, resumed, finished and found again', async ({ page }) => {
  await startUnscheduled(page, 'Draft the notes');
  const view = focusView(page, 'Draft the notes');
  const timer = view.getByRole('timer');
  await expect(timer).not.toHaveText('00:00');

  await view.getByRole('button', { name: 'Pause' }).click();
  await expect(view.getByRole('status')).toHaveText('Paused');
  const held = await timer.textContent();
  await page.waitForTimeout(1500);
  await expect(timer).toHaveText(held ?? '');

  await view.getByRole('button', { name: 'Resume' }).click();
  await expect(view.getByRole('status')).toHaveText('Focusing');
  await view.getByLabel('Reflection note').fill('Got the outline down');
  await finish(page);
  await expect(view).toBeHidden();
  await expect(dock(page).getByRole('button', { name: 'Start session' })).toBeFocused();

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Open history' }).click();
  const done = page.getByRole('list', { name: 'Completed sessions' });
  await expect(done).toContainText('Draft the notes');
  await expect(done).toContainText('Got the outline down');
});

test('the session keeps running when minimised and after a reload', async ({ page }) => {
  await startUnscheduled(page, 'Long read');
  await focusView(page, 'Long read').getByLabel('Reflection note').fill('Chapter two');
  const saved = page.waitForResponse((response) => response.request().method() === 'PATCH');
  await page.keyboard.press('Escape');
  await saved;

  const back = dock(page).getByRole('button', { name: /^Return to session/ });
  await expect(back).toBeFocused();
  await page.getByRole('link', { name: 'Goals' }).click();
  await expect(back).toBeVisible();
  // Only one session can run, so goals can't start another.
  await expect(page.getByRole('button', { name: /^Start session for/ }).first()).toBeDisabled();

  await page.reload();
  const view = focusView(page, 'Long read');
  await expect(view.getByLabel('Reflection note')).toHaveValue('Chapter two');
});

test('a forgotten session can be ended when the work stopped', async ({ page }) => {
  await startUnscheduled(page, 'Left running');

  // The server's record can't be aged from here, so its replies are.
  const aged = Date.now() - 5 * 60 * 60_000;
  await page.route(/\/api\/v1\/sessions(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const body = sessionListSchema.parse(await response.json());
    for (const session of body.sessions) {
      session.plannedMinutes = 60;
      session.startedAt = new Date(aged).toISOString();
      session.segments = [{ startedAt: session.startedAt, endedAt: null }];
    }
    await route.fulfill({ response, json: body });
  });
  await page.reload();

  const question = page.getByRole('dialog', { name: 'Still working?' });
  await expect(question).toContainText('has been running for 5h, 4h past its plan');
  await expect(question).toContainText('Keeps 1h of focus.');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Escape keeps going, and the question isn't put again at once.
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(focusView(page, 'Left running')).toBeVisible();

  await page.reload();
  let sent: unknown;
  await page.route(/\/complete$/, async (route) => {
    sent = route.request().postDataJSON();
    await page.unroute(/\/api\/v1\/sessions(\?.*)?$/);
    await route.continue({ postData: '{}' });
  });
  await question.getByRole('button', { name: 'Finish then' }).click();
  await expect(question).toBeHidden();
  await page
    .getByRole('dialog', { name: 'Session finished' })
    .getByRole('button', { name: 'Done' })
    .click();
  const { endedAt } = z.object({ endedAt: z.string() }).parse(sent);
  expect(Date.parse(endedAt)).toBe(aged + 60 * 60_000);
});

test('a finished repeating task leaves the days after it', async ({ page }) => {
  await page.getByRole('complementary').getByRole('button', { name: 'New block' }).click();
  const form = page.getByRole('dialog', { name: 'New block' });
  await form.getByLabel('Type').selectOption('TASK');
  await form.getByLabel('Title').fill('Read a chapter');
  await form.getByRole('combobox', { name: 'Goal' }).selectOption({ label: 'Run a 10K' });
  await form.getByLabel('Repeat').selectOption('daily');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();

  const task = page.getByRole('main').getByRole('button', { name: /^Read a chapter,/ });
  const next = page.getByRole('button', { name: 'Next day' });
  await next.click();
  await expect(task).toBeVisible();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await page.getByRole('button', { name: /^Done: Read a chapter/ }).click();
  await expect(task).toHaveAccessibleName(/, done/);

  await next.click();
  await expect(task).toHaveCount(0);
});

test('a discarded session is not kept', async ({ page }) => {
  await startUnscheduled(page, 'False start');
  const view = focusView(page, 'False start');
  await view.getByRole('button', { name: 'Discard session' }).click();
  await view.getByRole('button', { name: 'Yes, discard' }).click();
  await expect(view).toBeHidden();

  await page.goto('/settings/history');
  await expect(page.getByRole('main')).toContainText('No completed sessions yet.');
});

test('a session can be started from a goal and from a block', async ({ page }) => {
  await page.goto('/goals');
  await page.getByRole('button', { name: 'Start session for Run a 10K' }).click();
  await timerOnly(page);
  const goalView = focusView(page, 'Run a 10K');
  await finish(page);
  await expect(goalView).toBeHidden();

  await page.goto('/today');
  await page.getByRole('complementary').getByRole('button', { name: 'New block' }).click();
  const form = page.getByRole('dialog', { name: 'New block' });
  await form.getByLabel('Title').fill('Stretching');
  await form.getByLabel('Repeat').selectOption('daily');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();

  await page
    .getByRole('main')
    .getByRole('button', { name: /^Stretching,/ })
    .click();
  await page
    .getByRole('dialog', { name: 'Stretching' })
    .getByRole('button', { name: 'Start session' })
    .click();
  await timerOnly(page);
  await expect(focusView(page, 'Stretching')).toContainText('planned');
});

test('a session shows on the calendar as deep work that cannot be moved', async ({ page }) => {
  await startUnscheduled(page, 'Calendar proof');
  await finish(page);

  const entry = page
    .getByRole('main')
    .getByRole('button', { name: /^Calendar proof,.*Deep work, recorded session$/ });
  await expect(entry).toBeVisible();
  await entry.click();
  const details = page.getByRole('dialog', { name: 'Calendar proof' });
  await expect(details).toContainText('focused');
  await details.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('checkbox', { name: 'Deep work' }).click();
  await expect(entry).toHaveCount(0);
});

test('a finished session can be renamed, started again and deleted', async ({ page }) => {
  await startUnscheduled(page, 'Rough name');
  await finish(page);
  await page.goto('/settings/history');

  await page.getByRole('button', { name: /^Rough name/ }).click();
  const details = page.getByRole('dialog', { name: 'Rough name' });
  await details.getByLabel('Title').fill('Better name');
  await details.getByLabel('Goal').selectOption({ label: 'Run a 10K' });
  await details.getByRole('button', { name: 'Save changes' }).click();

  const done = page.getByRole('list', { name: 'Completed sessions' });
  await expect(done).toContainText('Better name');
  await expect(done).toContainText('Run a 10K');

  await page.getByRole('button', { name: 'Better name' }).click();
  await page.getByRole('button', { name: 'Start again' }).click();
  await timerOnly(page);
  const view = focusView(page, 'Better name');
  await view.getByRole('button', { name: 'Discard session' }).click();
  await view.getByRole('button', { name: 'Yes, discard' }).click();

  await page.getByRole('button', { name: 'Better name' }).click();
  await page.getByRole('button', { name: 'Delete Better name' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('main')).toContainText('No completed sessions yet.');
});

test('a timed session counts down, and the history can be exported', async ({ page }) => {
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  // Twenty-five minutes on the dial: from none, a quarter hour and ten steps.
  const dial = dialog.getByRole('slider', { name: 'Length dial' });
  await dial.press('PageUp');
  for (let step = 0; step < 10; step += 1) await dial.press('ArrowUp');
  await timerOnly(page);
  const view = focusView(page, 'Focus session');
  await expect(view).toContainText(/planned 25m · 2\d:\d\d left/);
  await finish(page);

  await page.getByRole('link', { name: 'Settings' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Session history/ }).click();
  expect((await download).suggestedFilename()).toBe('intent-sessions.csv');
});

test('the length is set on the dial, where the top means open-ended', async ({ page }) => {
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  const dial = dialog.getByRole('slider', { name: 'Length dial' });
  await expect(dial).toHaveAttribute('aria-valuetext', 'Open-ended');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The right of the dial is a quarter turn: two hours.
  const box = await dial.boundingBox();
  if (!box) throw new Error('No dial');
  await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2);
  await expect(dial).toHaveAttribute('aria-valuetext', '2h');
  // A pointer draws no focus ring. The keyboard does.
  await expect(dial).toHaveCSS('outline-style', 'none');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.15);
  await expect(dial).toHaveAttribute('aria-valuetext', 'Open-ended');
  await dial.press('PageUp');
  await dial.press('ArrowUp');
  await expect(dial).not.toHaveCSS('outline-style', 'none');
  await timerOnly(page);
  await expect(page.getByText('planned 16m')).toBeVisible();
});

test('a chosen theme applies at once and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();

  await page.getByLabel('Theme').selectOption('Dark');
  await expect.poll(background).not.toBe(light);
  await page.reload();
  await expect(page.getByLabel('Theme')).toHaveValue('dark');
  expect(await background()).not.toBe(light);

  const dark = await background();
  await page.getByLabel('Theme').selectOption('Grey');
  await expect.poll(background).not.toBe(dark);
  expect(await background()).not.toBe(light);

  await page.getByLabel('Theme').selectOption('System');
  await expect.poll(background).toBe(light);
});

test('the grey theme has no accessibility violations', async ({ page }) => {
  await page.goto('/settings');
  await page.getByLabel('Theme').selectOption('Grey');
  await expect(page.getByLabel('Theme')).toHaveValue('grey');
  for (const address of ['/settings', '/home', '/today', '/goals', '/sessions?view=stats']) {
    await page.goto(address);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'grey');
    await expect(page.getByRole('main').getByText(/^Loading/)).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('the bottom bar moves between workspaces and starts a session', async ({ page }) => {
    await dock(page).getByRole('link', { name: 'Goals' }).click();
    await expect(page).toHaveURL('/goals');
    await dock(page).getByRole('link', { name: 'Sessions' }).click();
    await expect(page).toHaveURL('/sessions');
    // Settings is in the header of Home, and in the sidebar everywhere else.
    await dock(page).getByRole('link', { name: 'Home' }).click();
    await expect(page).toHaveURL('/home');
    await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL('/settings');
    await dock(page).getByRole('link', { name: 'Calendar' }).click();
    await expect(page).toHaveURL('/today');
    await page.getByRole('button', { name: 'Sidebar' }).click();
    await page
      .getByRole('complementary', { name: 'Sidebar' })
      .getByRole('link', { name: 'Settings' })
      .click();
    await expect(page).toHaveURL('/settings');
    await startUnscheduled(page, 'On the go');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('the calendar header fits on one line', async ({ page }) => {
    await page.goto('/today');
    await expect(page.getByRole('heading', { level: 1, name: /\d/ })).toBeVisible();
    await page.getByRole('button', { name: 'Day view' }).press('Enter');
    await page.getByRole('menuitemradio', { name: 'Week' }).press('Enter');

    const header = await page.getByRole('banner').boundingBox();
    expect(header?.height).toBeLessThanOrEqual(64);
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme, reducedMotion: 'reduce' });

    test('the focus view and history have no accessibility violations', async ({ page }) => {
      const violations = async () =>
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations.map((violation) => violation.id);

      await startUnscheduled(page, 'Check contrast');
      expect(await violations()).toEqual([]);

      const view = focusView(page, 'Check contrast');
      await finish(page);
      await expect(view).toBeHidden();
      await page.goto('/settings/history');
      await expect(page.getByRole('list', { name: 'Completed sessions' })).toContainText(
        'Check contrast',
      );
      expect(await violations()).toEqual([]);
    });
  });
}

test('a goal named with one very long word stays in its place', async ({ page }) => {
  const title = 'Donaudampfschifffahrtselektrizitaetenhauptbetriebswerkbauunterbeamtengesellschaft';
  const made = await page.request.post('/api/v1/goals', { data: { title, color: 'teal' } });
  expect(made.ok()).toBe(true);
  await page.goto('/today');
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  await dialog.getByLabel('What are you working on?').fill('Draft the notes');
  await dialog.getByLabel('Goal (optional)').selectOption(title);
  await timerOnly(page);
  await expect(focusView(page, 'Draft the notes')).toBeVisible();
  await finish(page);

  await page.goto('/sessions?view=stats');
  const filter = page.getByRole('button', { name: title });
  await expect(filter).toBeVisible();
  expect(await filter.evaluate((it) => it.scrollWidth - it.clientWidth)).toBe(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/settings/history');
  const session = page
    .getByRole('list', { name: 'Completed sessions' })
    .getByRole('button', { name: /Draft the notes/ })
    .first();
  await expect(session).toContainText(title);
  expect(await session.evaluate((it) => it.scrollWidth - it.clientWidth)).toBe(0);
});
