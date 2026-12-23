import { expect, type Page } from '@playwright/test';

export async function chooseView(page: Page, view: 'Day' | 'Week' | 'Month') {
  // By keyboard, so that a pointer resting on the button can't open and close the menu.
  await page.getByRole('button', { name: /view$/ }).press('Enter');
  await page.getByRole('menuitemradio', { name: view }).press('Enter');
  await expect(page.getByRole('button', { name: `${view} view` })).toBeVisible();
}

export async function continueAsGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page).toHaveURL('/today');
}
