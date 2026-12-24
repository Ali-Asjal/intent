import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Session } from '../../src/contracts/sessions';
import { continueAsGuest, raiseDock } from './guest';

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

const stored = (page: Page, store: 'frames' | 'renders') =>
  page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const opening = indexedDB.open('intent-media');
        opening.onerror = () => {
          reject(new Error('Could not open'));
        };
        opening.onsuccess = () => {
          const count = opening.result.transaction(name).objectStore(name).count();
          count.onsuccess = () => {
            opening.result.close();
            resolve(count.result);
          };
        };
      }),
    store,
  );

test('a recorded session becomes a clip that can be edited live, downloaded and cleared', async ({
  page,
}) => {
  // It records in real time, which takes most of the usual limit by itself.
  test.slow();
  const elsewhere: string[] = [];
  const sent: number[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost') elsewhere.push(url.host);
    sent.push(request.postData()?.length ?? 0);
  });
  await continueAsGuest(page);
  await raiseDock(page);
  await page
    .getByRole('region', { name: 'Focus session' })
    .getByRole('button', { name: 'Start session' })
    .click();
  await page.getByRole('button', { name: 'Start with recording' }).click();
  await expect.poll(() => stored(page, 'frames'), { timeout: 15_000 }).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Finish session' }).click();

  // Made without being asked.
  await expect.poll(() => stored(page, 'renders'), { timeout: 30_000 }).toBe(1);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/sessions');
  const cards = page.getByRole('list', { name: 'Gallery' }).getByRole('button');
  await expect(cards).toHaveCount(1);
  await expect(cards.locator('img')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await cards.click();

  const preview = page.getByRole('img', { name: /^Timelapse of/ });
  const shape = () => preview.evaluate((canvas: HTMLCanvasElement) => canvas.width / canvas.height);
  /** What is on the canvas now, to tell whether a change redrew it. */
  const picture = () =>
    preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL('image/jpeg', 0.5));
  const changes = async (change: () => Promise<void>) => {
    const before = await picture();
    await change();
    await expect.poll(async () => (await picture()) === before).toBe(false);
  };
  const tab = (name: string) => page.getByRole('tab', { name }).click();
  const revert = page.getByRole('button', { name: 'Revert' });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await expect(revert).toBeDisabled();

  await changes(() => page.getByRole('button', { name: 'Signature' }).click());
  await changes(() => page.getByRole('textbox', { name: 'Tag' }).fill('Building'));
  await tab('Timers');
  await changes(() => page.getByRole('button', { name: 'Ring' }).click());
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await tab('Trim');
  const start = page.getByRole('slider', { name: 'Start of the clip' });
  await start.press('ArrowRight');
  await expect(start).toHaveAttribute('aria-valuenow', '100');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await tab('Speed');
  const speed = page.getByRole('slider', { name: 'Speed' });
  await speed.fill('0.5');
  await expect(page.getByText('Speed 0.5×')).toBeVisible();

  await tab('Ratio');
  await page.getByRole('button', { name: 'Portrait 9:16' }).click();
  await expect.poll(shape).toBeCloseTo(9 / 16, 2);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Edits last, and nothing more is kept for them.
  await page.reload();
  await expect.poll(shape).toBeCloseTo(9 / 16, 2);
  expect(await stored(page, 'renders')).toBe(1);

  // Editing needs only the clip.
  await page.getByRole('button', { name: 'Delete raw frames' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => stored(page, 'frames')).toBe(0);

  const download = async () => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).click(),
    ]);
    return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
  };
  const video = await download();
  // Playwright's own Chromium, used in CI, can't make H.264, so there it is WebM.
  expect(video.name).toMatch(/^intent-\d{4}-\d{2}-\d{2}-9x16\.(mp4|webm)$/);
  const isMp4 = video.name.endsWith('.mp4');
  const opening = isMp4 ? video.bytes.subarray(4, 8).toString() : video.bytes.toString('hex', 0, 4);
  expect(opening).toBe(isMp4 ? 'ftyp' : '1a45dfa3');
  const size = await page.evaluate(
    async ([base64 = '', type]) => {
      const element = document.createElement('video');
      element.src = URL.createObjectURL(new Blob([Uint8Array.fromBase64(base64)], { type }));
      await new Promise((resolve) => {
        element.onloadedmetadata = resolve;
      });
      return element.videoWidth / element.videoHeight;
    },
    [video.bytes.toString('base64'), isMp4 ? 'video/mp4' : 'video/webm'],
  );
  expect(size).toBeCloseTo(9 / 16, 2);

  await revert.click();
  await expect(revert).toBeDisabled();
  await expect.poll(shape).toBeCloseTo(16 / 9, 2);
  expect((await download()).name).toContain('16x9');

  await page.getByRole('button', { name: 'Back to the gallery' }).click();
  await expect(cards).toHaveCount(1);

  // The history plays it too, and closing it returns there.
  await page.goto('/settings/history');
  const play = page.getByRole('button', { name: /^Play the timelapse of/ });
  await play.click();
  await expect(preview).toBeVisible();
  await page.getByRole('button', { name: 'Back to the history' }).click();
  await expect(play).toBeFocused();

  // Deleting the session takes its clip with it.
  await page.goto('/settings/history');
  await page
    .getByRole('list', { name: 'Completed sessions' })
    .getByRole('button', { name: /^Focus session/ })
    .click();
  await page.getByRole('button', { name: /^Delete / }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => stored(page, 'renders')).toBe(0);

  // Only details of the clip left the browser.
  expect(elsewhere).toEqual([]);
  expect(Math.max(...sent)).toBeLessThan(2000);
});

test('a session without a camera has a clock, and its own page', async ({ page }) => {
  await continueAsGuest(page);
  await raiseDock(page);
  await page
    .getByRole('region', { name: 'Focus session' })
    .getByRole('button', { name: 'Start session' })
    .click();
  await page.getByRole('button', { name: 'Start timer only' }).click();
  await page.getByRole('button', { name: 'Finish session' }).click();
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/sessions');
  const sidebar = page.getByRole('complementary');
  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByRole('group', { name: 'Days with focus' })).toBeVisible();
  // The sidebar holds only the filters of the view beside it.
  await expect(sidebar.getByRole('region')).toHaveCount(2);
  await expect(sidebar.getByRole('region', { name: 'Tag' })).toBeVisible();
  await page.getByRole('button', { name: 'Gallery' }).click();
  await expect(sidebar.getByRole('region', { name: 'Show' })).toBeVisible();

  const card = page.getByRole('list', { name: 'Gallery' }).getByRole('button');
  await sidebar.getByRole('button', { name: 'With a timelapse' }).click();
  await expect(page.getByText('No sessions like that here.')).toBeVisible();
  await sidebar.getByRole('button', { name: 'Without one' }).click();
  await expect(card.locator('svg')).toBeVisible();
  await card.click();
  await expect(page.getByText('This session has no timelapse.')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Back in the browser closes it, and the card has the focus again.
  await page.goBack();
  await expect(card).toBeFocused();

  // Only that once: a filter that draws it anew leaves the focus where it is.
  await sidebar.getByRole('button', { name: 'With a timelapse' }).click();
  await expect(card).toHaveCount(0);
  const all = sidebar.getByRole('button', { name: 'All sessions' });
  await all.click();
  await expect(card).toBeVisible();
  await expect(all).toBeFocused();
});

test('a browser that cannot make H.264 gets WebM instead', async ({ page }) => {
  // Said inside the worker that encodes, which loads its scripts from the same place as the page.
  await page.route(/\.js(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const patch = `if (typeof WorkerGlobalScope !== 'undefined' && self.VideoEncoder && !self.noAvc) {
      self.noAvc = true;
      const ask = VideoEncoder.isConfigSupported.bind(VideoEncoder);
      VideoEncoder.isConfigSupported = (config) =>
        config.codec.startsWith('avc') ? Promise.resolve({ supported: false, config }) : ask(config);
    }\n`;
    await route.fulfill({ response, body: patch + (await response.text()) });
  });
  await continueAsGuest(page);
  await raiseDock(page);
  await page
    .getByRole('region', { name: 'Focus session' })
    .getByRole('button', { name: 'Start session' })
    .click();
  await page.getByRole('button', { name: 'Start with recording' }).click();
  await expect.poll(() => stored(page, 'frames'), { timeout: 15_000 }).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Finish session' }).click();
  await expect.poll(() => stored(page, 'renders'), { timeout: 30_000 }).toBe(1);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/sessions');
  await page.getByRole('list', { name: 'Gallery' }).getByRole('button').click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  // Edited, so that the clip is read back and encoded again.
  await page.getByRole('button', { name: 'Signature' }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.webm$/);
  expect((await readFile(await file.path())).toString('hex', 0, 4)).toBe('1a45dfa3');
});

test('a long gallery is shown some at a time, and returns to where it was', async ({ page }) => {
  await continueAsGuest(page);
  const sessions = Array.from({ length: 50 }, (_, index): Session => {
    const day = String(28 - (index % 28)).padStart(2, '0');
    const month = index < 28 ? '11' : '10';
    const segment = {
      startedAt: `2026-${month}-${day}T09:00:00.000Z`,
      endedAt: `2026-${month}-${day}T10:00:00.000Z`,
    };
    return {
      ...segment,
      id: `session-${String(index)}`,
      title: `Session ${String(index + 1)}`,
      status: 'COMPLETED',
      plannedMinutes: null,
      timerMode: 'STOPWATCH',
      pomodoro: null,
      timeZone: 'UTC',
      reflection: null,
      timeBlockId: null,
      goalId: null,
      milestoneId: null,
      goalTitle: null,
      goalColor: null,
      milestoneTitle: null,
      tag: null,
      segments: [segment],
    };
  });
  await page.route(/\/api\/v1\/sessions(\?.*)?$/, (route) =>
    route.fulfill({ json: { sessions, now: new Date().toISOString() } }),
  );
  await page.goto('/sessions');
  const cards = page.getByRole('list', { name: 'Gallery' }).getByRole('button');
  await expect(cards).toHaveCount(48);
  await page.getByRole('button', { name: 'Show more (2 left)' }).click();
  await expect(cards).toHaveCount(50);

  await cards.last().click();
  await expect(page.getByText('This session has no timelapse.')).toBeVisible();
  await page.goBack();
  await expect(cards.last()).toBeFocused();

  // The log in the history does the same, with whole days counted from the start.
  await page.goto('/settings/history');
  const log = page.getByRole('list', { name: 'Completed sessions' });
  await expect(log.getByRole('button')).toHaveCount(30);
  await page.getByRole('button', { name: 'Show more (20 left)' }).click();
  await expect(log.getByRole('button')).toHaveCount(50);
});

test.describe('a camera held upright', () => {
  /** A camera whose picture is tall, with a line near its top and bottom to see if they are kept. */
  const uprightCamera = () => {
    navigator.mediaDevices.getUserMedia = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No canvas');
      setInterval(() => {
        context.fillStyle = '#0000ff';
        context.fillRect(0, 0, 720, 1280);
        context.fillStyle = '#ff0000';
        context.fillRect(0, 0, 720, 100);
        context.fillRect(0, 1180, 720, 100);
      }, 100);
      return Promise.resolve(canvas.captureStream(10));
    };
  };

  test('gives an upright clip with the whole picture in it', async ({ page }) => {
    await page.addInitScript(uprightCamera);
    await continueAsGuest(page);
    await raiseDock(page);
    await page
      .getByRole('region', { name: 'Focus session' })
      .getByRole('button', { name: 'Start session' })
      .click();
    await page.getByRole('button', { name: 'Start with recording' }).click();
    await expect.poll(() => stored(page, 'frames'), { timeout: 15_000 }).toBeGreaterThan(3);
    await page.getByRole('button', { name: 'Finish session' }).click();
    await expect.poll(() => stored(page, 'renders'), { timeout: 30_000 }).toBe(1);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.goto('/sessions');
    await page.getByRole('list', { name: 'Gallery' }).getByRole('button').click();

    const preview = page.getByRole('img', { name: /^Timelapse of/ });
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    const look = () =>
      preview.evaluate((canvas: HTMLCanvasElement) => {
        const at = (share: number) => {
          const y = Math.round((canvas.height - 1) * share);
          const [red = 0, , blue = 0] =
            canvas.getContext('2d')?.getImageData(canvas.width / 2, y, 1, 1).data ?? [];
          return red > blue ? 'red' : 'blue';
        };
        const shape = canvas.width / canvas.height;
        return { upright: shape < 1, top: at(0.03), middle: at(0.5), bottom: at(0.97) };
      });
    await expect.poll(look).toEqual({ upright: true, top: 'red', middle: 'blue', bottom: 'red' });

    // That is how it was recorded, so there is nothing to put back.
    await expect(page.getByRole('button', { name: 'Revert' })).toBeDisabled();
    await page.getByRole('tab', { name: 'Ratio' }).click();
    await expect(page.getByRole('button', { name: 'Portrait 9:16' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // A wide cut of a tall picture is chosen up and down.
    await page.getByRole('button', { name: 'Landscape 16:9' }).click();
    await expect.poll(async () => (await look()).upright).toBe(false);
    await page.getByRole('slider', { name: 'Crop position' }).fill('0');
    await expect.poll(async () => (await look()).top).toBe('red');
    await page.getByRole('button', { name: 'Revert' }).click();
    await expect.poll(look).toEqual({ upright: true, top: 'red', middle: 'blue', bottom: 'red' });
  });
});
