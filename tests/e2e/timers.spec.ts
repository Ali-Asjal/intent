import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest, raiseDock, timerOnly } from './guest';
import { takeSessionClock } from './session-clock';

test.use({ storageState: { cookies: [], origins: [] } });

const dock = (page: Page) => page.getByRole('region', { name: 'Focus session' });
const view = (page: Page) => page.getByRole('dialog', { name: 'Focus session' });

/** Opens the start dialog on one way of timing, with time that can be moved on. */
async function choose(page: Page, timer: string) {
  await continueAsGuest(page);
  const clock = await takeSessionClock(page);
  await page.goto('/goals');
  await page.clock.runFor(1000);
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a session' });
  await dialog.getByRole('button', { name: timer }).click();
  return { clock, dialog };
}

test('a countdown runs down, then says how far over it is', async ({ page }) => {
  const { clock, dialog } = await choose(page, 'Countdown');
  // It needs an end, so the dial can't be left open.
  const dial = dialog.getByRole('slider', { name: 'Length dial' });
  await expect(dial).toHaveAttribute('aria-valuetext', '25m');
  await dial.press('Home');
  await expect(dial).toHaveAttribute('aria-valuetext', '5m');
  await timerOnly(page);

  const timer = view(page).getByRole('timer');
  await expect(timer).toHaveText(/^0[45]:\d\d$/);
  await clock.pass(3);
  await expect(timer).toHaveText(/^01:\d\d$/);
  await expect(page).toHaveTitle(/^01:\d\d left · Focus session$/);
  await clock.pass(3);
  await expect(view(page).getByRole('status')).toHaveText('Time’s up');
  await expect(timer).toHaveText(/^\+0[12]:\d\d$/);
  // Nothing is stopped for the person: the time still counts.
  expect(clock.asked).toEqual([]);
});

test('a pomodoro goes from focus to break and on to the next round', async ({ page }) => {
  const { clock, dialog } = await choose(page, 'Pomodoro');
  await expect(dialog.getByLabel('Focus', { exact: true })).toHaveValue('25');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await timerOnly(page);

  const status = view(page).getByRole('status');
  const timer = view(page).getByRole('timer');
  await expect(status).toHaveText('Focusing');
  await clock.pass(10);
  await expect(status).toHaveText('Focusing');
  await expect(timer).toHaveText(/^14:\d\d$/);

  await clock.pass(16);
  await expect(status).toHaveText('Short break');
  await expect(timer).toHaveText(/^0[23]:\d\d$/);
  // The break is no focus.
  await expect(view(page)).toContainText('25m focused');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Said in words while the timer itself is out of sight.
  await view(page).getByRole('button', { name: 'Minimise' }).click();
  // Just past its end, because the message doesn't stay for long.
  await clock.pass(4);
  await expect(page.getByText('Your break is over.').first()).toBeVisible();
  await raiseDock(page);
  await dock(page)
    .getByRole('button', { name: /Return to session/ })
    .click();
  await expect(view(page)).toContainText('round 2');
  await expect(status).toHaveText('Focusing');

  await clock.pass(25);
  await view(page).getByRole('button', { name: 'Skip break' }).click();
  await expect(view(page)).toContainText('round 3');
  await expect(status).toHaveText('Focusing');
});

test('a round slept through still ends on time, and the next one waits', async ({ page }) => {
  const { clock } = await choose(page, 'Pomodoro');
  await timerOnly(page);
  await expect(view(page).getByRole('status')).toHaveText('Focusing');
  await clock.pass(180, { asleep: true });
  await page.clock.runFor(1000);

  await expect(view(page)).toContainText('25m focused');
  await expect(view(page).getByRole('status')).toHaveText('Break’s over');
  await clock.pass(2);
  expect(clock.asked).not.toContain('resume');
  await view(page).getByRole('button', { name: 'Start round 2' }).click();
  await expect(view(page).getByRole('status')).toHaveText('Focusing');
});

test('rounds can be set by hand, and wait if asked to', async ({ page }) => {
  const { clock, dialog } = await choose(page, 'Pomodoro');
  await dialog.getByRole('button', { name: '50 / 10 minutes of focus and break' }).click();
  const focus = dialog.getByLabel('Focus', { exact: true });
  await expect(focus).toHaveValue('50');
  await focus.fill('2');
  await focus.blur();
  // The least a round can be.
  await expect(focus).toHaveValue('5');
  await dialog.getByLabel('Break', { exact: true }).fill('1');
  await dialog.getByLabel('Start each round by itself after a break').click();
  await timerOnly(page);
  await expect(view(page).getByRole('status')).toHaveText('Focusing');

  await clock.pass(7);
  await expect(view(page).getByRole('status')).toHaveText('Break’s over');
  expect(clock.asked).not.toContain('resume');
});
