import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest, finish, raiseDock, timerOnly } from './guest';

test.use({
  storageState: { cookies: [], origins: [] },
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      // Chrome's separate capture process crashes on the fake camera on Windows.
      '--enable-features=RunVideoCaptureServiceInBrowserProcess',
    ],
  },
});

test.beforeEach(async ({ page }) => {
  await continueAsGuest(page);
});

const dock = (page: Page) => page.getByRole('region', { name: 'Focus session' });
const camera = (page: Page) => page.getByRole('region', { name: 'Timelapse' });
const message = (page: Page) => camera(page).locator('[aria-live]');
const preview = (page: Page) => page.getByLabel('Camera preview');
const saved = (page: Page) => camera(page).getByText(/frames? saved in this browser/);

/** How many frames are in this browser, whoever they belong to. */
const framesOnDisk = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const opening = indexedDB.open('intent-media');
        opening.onerror = () => {
          reject(new Error('Could not open'));
        };
        opening.onsuccess = () => {
          const count = opening.result.transaction('frames').objectStore('frames').count();
          count.onsuccess = () => {
            opening.result.close();
            resolve(count.result);
          };
        };
      }),
  );

async function startRecording(page: Page) {
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  await page.getByRole('button', { name: 'Start with recording' }).click();
  await expect(message(page)).toHaveText('Recording');
  await expect(saved(page)).toBeVisible();
}

test('the camera records only when asked, and stops for a pause and at the end', async ({
  page,
}) => {
  // It records in real time, which takes most of the usual limit by itself.
  test.slow();
  const sent: string[] = [];
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost') elsewhere.push(url.host);
    sent.push(request.postData() ?? '');
  });

  await startRecording(page);
  await expect(preview(page)).toBeVisible();
  await expect.poll(() => framesOnDisk(page)).toBeGreaterThan(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(message(page)).toContainText('paused');
  await expect(preview(page)).toBeHidden();
  const paused = await framesOnDisk(page);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(message(page)).toHaveText('Recording');
  await expect.poll(() => framesOnDisk(page)).toBeGreaterThan(paused);

  await page.keyboard.press('Escape');
  await expect(dock(page).getByRole('button', { name: /camera recording/ })).toBeVisible();
  await raiseDock(page);
  await dock(page)
    .getByRole('button', { name: /^Return to session/ })
    .click();
  await finish(page);
  const kept = await framesOnDisk(page);
  await page.waitForTimeout(2500);
  expect(await framesOnDisk(page)).toBe(kept);

  // Nothing but small notes about the session leaves the browser.
  expect(elsewhere).toEqual([]);
  expect(Math.max(...sent.map((body) => body.length))).toBeLessThan(2000);
});

test('a timer can take up the camera part way through', async ({ page }) => {
  await raiseDock(page);
  await dock(page).getByRole('button', { name: 'Start session' }).click();
  await timerOnly(page);
  await expect(message(page)).toContainText('The camera is off');
  await expect(preview(page)).toBeHidden();

  await camera(page).getByRole('button', { name: 'Record timelapse' }).click();
  await expect(preview(page)).toBeVisible();
  // Large, with everything still on a small laptop's screen.
  for (const [width, height] of [
    [1366, 650],
    [1920, 950],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect((await preview(page).boundingBox())?.width).toBeGreaterThan(850);
    const view = page.getByRole('dialog');
    expect(await view.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
  }
  await camera(page).getByRole('button', { name: 'Turn camera off' }).click();
  await expect(preview(page)).toBeHidden();
});

test('a reload keeps the frames and offers to recover', async ({ page }) => {
  await startRecording(page);
  await expect.poll(() => framesOnDisk(page)).toBeGreaterThan(1);

  await page.reload();
  await expect(message(page)).toHaveText('Recording was interrupted.');
  await expect(preview(page)).toBeHidden();
  const before = await framesOnDisk(page);
  expect(before).toBeGreaterThan(1);
  await camera(page).getByRole('button', { name: 'Resume recording' }).press('Enter');
  await expect(message(page)).toHaveText('Recording');
  await expect.poll(() => framesOnDisk(page)).toBeGreaterThan(before);

  await page.reload();
  await camera(page).getByRole('button', { name: 'Finish at last frame' }).click();
  await expect(page.getByRole('dialog', { name: 'Session finished' })).toBeVisible();
});

test('only one tab records, and discarding deletes the footage', async ({ page, context }) => {
  await startRecording(page);

  const second = await context.newPage();
  await second.goto('/today');
  await expect(message(second)).toContainText('Another tab');

  await second.getByRole('button', { name: 'Discard session' }).click();
  await second.getByRole('button', { name: 'Yes, discard' }).click();
  await expect(preview(page)).toBeHidden();
  await expect.poll(() => framesOnDisk(page)).toBe(0);
});

test('signing out offers to delete the footage', async ({ page }) => {
  await startRecording(page);
  await finish(page);

  await page.goto('/settings');
  await page.getByRole('complementary').getByRole('button', { name: 'Sign out' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete recordings from this browser?' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Delete and sign out' }).click();
  await expect(page).toHaveURL('/');
  expect(await framesOnDisk(page)).toBe(0);
});
