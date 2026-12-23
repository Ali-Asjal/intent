import { test as setup } from '@playwright/test';
import { continueAsGuest } from './guest';

setup('sign in as a guest', async ({ page }) => {
  await continueAsGuest(page);
  await page.context().storageState({ path: 'test-results/.auth/guest.json' });
});
