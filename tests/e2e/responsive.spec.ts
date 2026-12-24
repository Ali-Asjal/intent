import { expect, test, type Page } from '@playwright/test';
import { chooseView, continueAsGuest, raiseDock } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

const sizes = [
  { name: 'a small phone', width: 320, height: 568, touch: true },
  { name: 'a phone', width: 390, height: 844, touch: true },
  { name: 'a phone on its side', width: 844, height: 390, touch: true },
  { name: 'a tablet', width: 768, height: 1024, touch: true },
  { name: 'a tablet on its side', width: 1024, height: 768, touch: true },
  { name: 'a laptop', width: 1280, height: 720, touch: false },
  { name: 'a large monitor', width: 2560, height: 1440, touch: false },
];

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const toggle = (page: Page) => page.getByRole('button', { name: 'Sidebar' });
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Sidebar' });
const title = (page: Page) => page.getByRole('heading', { level: 1 });

/** Buttons, links and fields that reach out of the window with no way to scroll to them. */
const outOfReach = (page: Page) =>
  page.evaluate(() => {
    const scrolls = (element: Element | null): boolean =>
      element !== null &&
      ((/auto|scroll/.test(getComputedStyle(element).overflowX) &&
        element.scrollWidth > element.clientWidth) ||
        scrolls(element.parentElement));
    return [...document.querySelectorAll('button, a, input, select, textarea')]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        const { visibility } = getComputedStyle(element);
        if (box.width === 0 || visibility === 'hidden' || element.closest('.sr-only, [inert]')) {
          return false;
        }
        return (box.left < -1 || box.right > window.innerWidth + 1) && !scrolls(element);
      })
      .map((element) => element.getAttribute('aria-label') ?? element.textContent);
  });

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

type Point = { x: number; y: number };

/** One finger from one place to another, resting where it starts until `held` is done. */
async function touch(page: Page, from: Point, to: Point, held?: () => Promise<void>) {
  const input = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    input.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [from]);
  await held?.();
  const steps = 8;
  for (let step = 1; step <= steps; step += 1) {
    const share = step / steps;
    // No quicker than a hand, because what is dragged is followed as it goes.
    await page.waitForTimeout(16);
    await send('touchMove', [
      { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share },
    ]);
  }
  await send('touchEnd', []);
  await input.detach();
  // A tap straight after a flick only stops the glide, as on any touch screen.
  await page.waitForTimeout(500);
}

for (const { name, width, height, touch: hasTouch } of sizes) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, hasTouch, isMobile: hasTouch });

    test('every page and window fits', async ({ page }) => {
      await continueAsGuest(page, { week: true });
      for (const path of [
        '/today',
        '/goals',
        '/sessions',
        '/sessions?view=stats',
        '/settings',
        '/settings/history',
      ]) {
        await page.goto(path);
        await expect(page.getByRole('main').getByText(/^Loading/)).toHaveCount(0);
        expect(await pageOverflow(page), path).toBeLessThanOrEqual(0);
        expect(await outOfReach(page), path).toEqual([]);
      }
      for (const view of ['Week', 'Month'] as const) {
        await page.goto('/today');
        await chooseView(page, view);
        expect(await pageOverflow(page), view).toBeLessThanOrEqual(0);
        expect(await outOfReach(page), view).toEqual([]);
      }

      await raiseDock(page);
      expect(await outOfReach(page), 'dock').toEqual([]);
      await page
        .getByRole('region', { name: 'Focus session' })
        .getByRole('button', { name: /^Start/ })
        .last()
        .click();
      const box = await page.getByRole('dialog', { name: 'Start a session' }).boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect(box?.y).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
    });
  });
}

test.describe('on a phone', () => {
  test.use(phone);

  test.beforeEach(async ({ page }) => {
    // 22 December 2026 is a Tuesday.
    await page.clock.setFixedTime(new Date('2026-12-22T09:30:00'));
    await continueAsGuest(page);
    await expect(title(page)).toContainText('Tue 22 Dec');
  });

  test('the sidebar is a drawer that goes away once something in it is chosen', async ({
    page,
  }) => {
    await expect(sidebar(page)).toBeHidden();
    await toggle(page).tap();
    await expect(sidebar(page)).toBeVisible();
    await sidebar(page).getByRole('button', { name: 'Go to Thursday 24 December' }).tap();
    await expect(sidebar(page)).toBeHidden();
    await expect(title(page)).toContainText('Thu 24 Dec');

    // Switching a calendar off leaves it open, to switch others.
    await toggle(page).tap();
    await sidebar(page).getByLabel('Events').tap();
    await expect(sidebar(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sidebar(page)).toBeHidden();

    // So do a tap beside it and a swipe to the left.
    await toggle(page).tap();
    await page.touchscreen.tap(375, 500);
    await expect(sidebar(page)).toBeHidden();
    await toggle(page).tap();
    await expect(sidebar(page)).toBeVisible();
    await touch(page, { x: 250, y: 600 }, { x: 60, y: 600 });
    await expect(sidebar(page)).toBeHidden();

    // What it opened gives the focus back to something that can still be seen.
    await toggle(page).tap();
    await sidebar(page).getByRole('button', { name: 'New block' }).tap();
    const dialog = page.getByRole('dialog', { name: 'New block' });
    await expect(dialog).toBeVisible();
    await expect(sidebar(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(toggle(page)).toBeFocused();
  });

  test('a tap adds a block, and a swipe turns the day', async ({ page }) => {
    await page.touchscreen.tap(215, 480);
    const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
    await expect(quickAdd).toBeVisible();
    await quickAdd.getByLabel('Title').fill('Call home');
    await quickAdd.getByRole('button', { name: 'Save' }).tap();
    await expect(page.getByRole('main').getByRole('button', { name: /^Call home,/ })).toBeVisible();

    await touch(page, { x: 330, y: 560 }, { x: 90, y: 565 });
    await expect(title(page)).toContainText('Wed 23 Dec');
    await expect(quickAdd).toBeHidden();
    await touch(page, { x: 90, y: 560 }, { x: 330, y: 565 });
    await expect(title(page)).toContainText('Tue 22 Dec');
    // Up and down still only scrolls.
    await touch(page, { x: 215, y: 600 }, { x: 225, y: 300 });
    await expect(title(page)).toContainText('Tue 22 Dec');
    await expect(quickAdd).toBeHidden();
  });

  test('a milestone can be dragged out of the drawer onto the calendar', async ({ page }) => {
    await toggle(page).tap();
    const milestone = sidebar(page).getByText('Put it online').first();
    // Once the lists above it have loaded and it has stopped moving.
    await milestone.hover({ trial: true });
    await expect(sidebar(page).getByRole('list', { name: 'Later' })).toBeVisible();
    const box = await milestone.boundingBox();
    if (!box) throw new Error('The milestone is not shown.');
    await touch(page, { x: box.x + 20, y: box.y + box.height / 2 }, { x: 220, y: 420 }, () =>
      expect(page.locator('[data-dragging]')).toHaveCount(1),
    );
    await toggle(page).tap();
    await expect(
      page.getByRole('main').getByRole('button', { name: /^Put it online,/ }),
    ).toBeVisible();
  });

  test('a whole month fits, and a week starts at today beside its hours', async ({ page }) => {
    await chooseView(page, 'Month');
    const sunday = page.getByRole('button', { name: 'Show Sunday 27 December' });
    await expect(sunday).toBeInViewport({ ratio: 1 });

    await chooseView(page, 'Week');
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Tue 22 Dec', exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('All day', { exact: true })).toBeInViewport({ ratio: 1 });
  });

  test('a goal can be added from the header', async ({ page }) => {
    await page.goto('/goals');
    await page.getByRole('button', { name: 'New goal' }).tap();
    await expect(page.getByRole('textbox', { name: 'Title' })).toBeInViewport();
    await page.getByRole('button', { name: 'Cancel' }).tap();
    await expect(page.getByRole('button', { name: 'New goal' })).toBeFocused();
  });
});

test('the dock says how the day is going only where there is room', async ({ page }) => {
  await continueAsGuest(page, { week: true });
  const focused = page.getByText('Focused today:');
  await raiseDock(page);
  await expect(focused).toBeVisible();
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(focused).toBeHidden();
});

test('stats use the width there is', async ({ page }) => {
  await continueAsGuest(page, { week: true });
  await page.goto('/sessions?view=stats');
  const graph = page.getByRole('heading', { name: /^Focus by/ });
  const bests = page.getByRole('heading', { name: 'Personal bests' });
  const top = async (heading: typeof graph) => (await heading.boundingBox())?.y ?? 0;
  await expect(bests).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(async () => (await top(bests)) - (await top(graph))).toBe(0);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect.poll(async () => (await top(bests)) - (await top(graph))).toBeGreaterThan(100);
});
