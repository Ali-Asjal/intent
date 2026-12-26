import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseView, raiseDock } from './guest';

const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function accessibilityViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(wcag).analyze();
  return violations.map((violation) => violation.id);
}

// The date is only known in the browser, so it shows that the page is ready for input.
async function openCalendar(page: Page) {
  await page.goto('/today');
  await expect(page.getByRole('heading', { level: 1, name: /\d/ })).toBeVisible();
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element is not on screen');
  return box;
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of [
      '/',
      '/home',
      '/today',
      '/goals',
      '/sessions',
      '/sessions?view=stats',
      '/settings',
      '/settings/history',
    ]) {
      test(`${path} has no accessibility violations`, async ({ page }) => {
        await page.goto(path);

        expect(await accessibilityViolations(page)).toEqual([]);
      });
    }

    test('the week view has no accessibility violations', async ({ page }) => {
      await openCalendar(page);
      await chooseView(page, 'Week');
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(7);

      expect(await accessibilityViolations(page)).toEqual([]);
    });

    test('the open narrow sidebar has no accessibility violations', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openCalendar(page);
      await page.getByRole('button', { name: 'Sidebar' }).click();
      // Wait for the panel to finish opening before its colours are measured.
      await expect
        .poll(() => page.getByRole('complementary').evaluate((el) => el.getAnimations().length))
        .toBe(0);

      expect(await accessibilityViolations(page)).toEqual([]);
    });
  });
}

test('the header and dock move between workspaces, each with its own sidebar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await expect(page).toHaveURL('/home');

  const modes = page.getByRole('navigation', { name: 'Workspace' });
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  const dock = page.getByRole('region', { name: 'Focus session' });

  await expect(modes.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  await modes.getByRole('link', { name: 'Calendar' }).click();
  await expect(page).toHaveURL('/today');
  await expect(modes.getByRole('link', { name: 'Calendar' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  for (const name of ['My calendars', 'Goals', 'Horizon', 'Later']) {
    await expect(sidebar.getByRole('heading', { name, exact: true })).toBeVisible();
  }

  await modes.getByRole('link', { name: 'Goals' }).click();
  await expect(page).toHaveURL('/goals');
  await expect(sidebar.getByRole('button', { name: 'New goal' })).toBeVisible();
  await expect(page.getByRole('button', { name: /view$/ })).toHaveCount(0);
  await sidebar.getByRole('button', { name: 'Paused' }).click();
  await expect(page.getByRole('main')).toContainText('No paused goals yet.');

  await expect(dock.getByRole('link')).toHaveCount(0);
  await modes.getByRole('link', { name: 'Sessions' }).click();
  await expect(page).toHaveURL('/sessions');
  await expect(modes.getByRole('link', { name: 'Sessions' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(sidebar.getByRole('heading', { name: 'Show' })).toBeVisible();

  await sidebar.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL('/settings');
  await expect(modes.locator('[aria-current]')).toHaveCount(0);

  await modes.getByRole('link', { name: 'Calendar' }).click();
  await expect(page).toHaveURL('/today');
});

test('the header has the date on the left, then the view and the workspaces on the right', async ({
  page,
}) => {
  await openCalendar(page);
  const width = page.viewportSize()?.width ?? 0;

  const toggle = await boxOf(page.getByRole('button', { name: 'Sidebar' }));
  const date = await boxOf(page.getByRole('heading', { level: 1 }));
  const views = await boxOf(page.getByRole('button', { name: 'Day view' }));
  const modes = await boxOf(page.getByRole('navigation', { name: 'Workspace' }));

  expect(toggle.x).toBeLessThan(20);
  expect(date.x + date.width).toBeLessThan(width / 2);
  expect(views.x).toBeGreaterThan(width / 2);
  expect(views.x + views.width).toBeLessThan(modes.x);
  expect(width - (modes.x + modes.width)).toBeLessThanOrEqual(12);
  await expect(page.getByRole('banner').getByRole('img', { name: 'Intent' })).toBeVisible();

  await page.goto('/sessions');
  const tabs = await boxOf(page.getByRole('group', { name: 'Sessions view' }));
  expect(tabs.x).toBeGreaterThan(width / 2);
  expect(tabs.x + tabs.width).toBeLessThan(modes.x);
});

test('the sidebar can be hidden, and stays hidden across views and reloads', async ({ page }) => {
  await openCalendar(page);
  const toggle = page.getByRole('button', { name: 'Sidebar' });
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  const main = page.getByRole('main');
  const width = page.viewportSize()?.width;
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect((await boxOf(main)).x).toBe((await boxOf(sidebar)).width);

  await toggle.click();
  await expect(sidebar).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => (await boxOf(main)).width).toBe(width);

  await page.getByRole('link', { name: 'Goals' }).click();
  await expect(page).toHaveURL('/goals');
  await expect(sidebar).toBeHidden();
  await page.reload();
  await expect(sidebar).toBeHidden();

  await page.keyboard.press('Control+b');
  await expect(sidebar).toBeVisible();

  // Closing the sidebar from inside it must not drop focus.
  await sidebar.getByRole('button', { name: 'Paused' }).focus();
  await page.keyboard.press('Control+b');
  await expect(sidebar).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('settings and sign-out stay at the bottom of a long sidebar', async ({ page }) => {
  // Short enough that the calendar's sidebar has to scroll.
  await page.setViewportSize({ width: 1280, height: 600 });
  await openCalendar(page);
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  for (const control of [
    sidebar.getByRole('link', { name: 'Settings' }),
    sidebar.getByRole('button', { name: 'Sign out' }),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const box = await boxOf(control);
    expect(600 - (box.y + box.height)).toBeLessThanOrEqual(16);
  }
});

test('the dock waits at the bottom edge of the main area and rises when wanted', async ({
  page,
}) => {
  await page.goto('/today');
  const main = page.getByRole('main');
  const dock = page.getByRole('region', { name: 'Focus session' });
  const handle = page.getByRole('button', { name: 'Session controls' });
  const start = dock.getByRole('button', { name: 'Start session' });
  const height = page.viewportSize()?.height ?? 0;
  const middle = async (locator: Locator) => {
    const box = await boxOf(locator);
    return box.x + box.width / 2;
  };

  // Only its top shows, in the middle of the main area whatever the sidebar does.
  expect((await boxOf(main)).y + (await boxOf(main)).height).toBe(height);
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(handle).toHaveText('Start a session');
  expect(height - (await boxOf(handle)).y).toBeLessThanOrEqual(48);
  expect(Math.abs((await middle(dock)) - (await middle(main)))).toBeLessThanOrEqual(5);
  await page.getByRole('button', { name: 'Sidebar' }).click();
  await expect
    .poll(async () => Math.abs((await middle(dock)) - (await middle(main))))
    .toBeLessThanOrEqual(5);

  await handle.hover();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  const box = await boxOf(dock);
  expect(box.y + box.height).toBe(height);
  expect(box.height).toBeLessThanOrEqual(96);
  await page.mouse.move(400, 200);
  await expect(handle).toHaveAttribute('aria-expanded', 'false');

  // What it opens is centred over it, not over the whole window.
  for (const sidebarOpen of [false, true]) {
    if (sidebarOpen) await page.getByRole('button', { name: 'Sidebar' }).click();
    await raiseDock(page);
    // Measured first, because an open dialog hides the page behind it from role queries.
    const over = await middle(dock);
    await start.click();
    const dialog = page.getByRole('dialog', { name: 'Start a session' });
    expect(Math.abs((await middle(dialog)) - over)).toBeLessThanOrEqual(5);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  await page.getByRole('banner').click({ position: { x: 600, y: 5 } });
  await expect(handle).toHaveAttribute('aria-expanded', 'false');

  // A click holds it up until the next one elsewhere.
  await handle.click();
  await page.mouse.move(400, 200);
  await page.waitForTimeout(400);
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('banner').click({ position: { x: 600, y: 5 } });
  await expect(handle).toHaveAttribute('aria-expanded', 'false');

  // Tabbing to what it holds raises it too, without moving the page. Escape puts it away.
  await handle.focus();
  await page.keyboard.press('Tab');
  await expect(start).toBeFocused();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  expect((await boxOf(page.getByRole('banner'))).y).toBe(0);
  expect((await boxOf(dock)).y + (await boxOf(dock)).height).toBe(height);
  await page.keyboard.press('Escape');
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(handle).toBeFocused();
});

test('the date and view controls move through the schedule', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00'));
  await page.goto('/today');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Today Wed 30 Dec');

  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(heading).toHaveText('Day Thu 31 Dec');

  await chooseView(page, 'Week');
  await expect(heading).toContainText('This week');
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(7);
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toContainText(
    'Mon 28 Dec',
  );

  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toContainText(
    'Mon 4 Jan',
  );

  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toContainText(
    'Mon 28 Dec',
  );
});

for (const width of [320, 390]) {
  test(`a ${String(width)}px window collapses the sidebar and fits the dock`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });

    for (const path of ['/home', '/today', '/goals', '/sessions']) {
      await page.goto(path);
      const dock = await boxOf(page.getByRole('region', { name: 'Focus session' }));
      expect(dock.x).toBeGreaterThanOrEqual(0);
      expect(dock.x + dock.width).toBeLessThanOrEqual(width);
      expect(dock.height).toBeLessThanOrEqual(80);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    await openCalendar(page);
    const toggle = page.getByRole('button', { name: 'Sidebar' });
    const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
    await expect(sidebar).toBeHidden();
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(sidebar).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(sidebar).toBeHidden();
  });
}
