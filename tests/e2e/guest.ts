import { expect, type Page } from '@playwright/test';

export async function chooseView(page: Page, view: 'Day' | 'Week' | 'Month') {
  // By keyboard, so that a pointer resting on the button can't open and close the menu.
  await page.getByRole('button', { name: /view$/ }).press('Enter');
  await page.getByRole('menuitemradio', { name: view }).press('Enter');
  // Focus returns a moment after the menu closes, and would close whatever opened meanwhile.
  await expect(page.getByRole('button', { name: `${view} view` })).toBeFocused();
}

/**
 * Signs in as a new guest and opens the calendar, or with `home`, stays where signing in leads.
 * The calendar is empty unless `week` is set: without knowing where they are, the server gives a
 * guest sample goals but no sample week.
 */
export async function continueAsGuest(page: Page, { week = false, home = false } = {}) {
  const signIn = '**/api/auth/sign-in/anonymous';
  if (!week) {
    await page.route(signIn, async (route) => {
      const headers = await route.request().allHeaders();
      await route.continue({ headers: { ...headers, 'x-time-zone': '' } });
    });
  }
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  // The local database takes one connection, so guests made at the same moment wait in line.
  await expect(page).toHaveURL('/home', { timeout: 15_000 });
  await page.unroute(signIn);
  if (!home) await page.goto('/today');
}

/** Raises the dock, which waits at the bottom edge except on phones. */
export async function raiseDock(page: Page) {
  const handle = page.getByRole('button', { name: 'Session controls' });
  await expect(page.getByRole('region', { name: 'Focus session' })).toBeVisible();
  if (!(await handle.isVisible())) return;
  await expect(async () => {
    if ((await handle.getAttribute('aria-expanded')) !== 'true') await handle.click();
    await expect(handle).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
  }).toPass();
}

/** Answers how the session being started should run. */
export const timerOnly = (page: Page) =>
  page.getByRole('button', { name: 'Start timer only' }).click();

/** Finishes the running session and closes the look back at it. */
export async function finish(page: Page) {
  await page.getByRole('button', { name: 'Finish session' }).click();
  const wrapUp = page.getByRole('dialog', { name: 'Session finished' });
  await wrapUp.getByRole('button', { name: 'Done' }).click();
  await expect(wrapUp).toBeHidden();
}
