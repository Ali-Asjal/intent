import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseView } from './guest';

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

    for (const path of ['/', '/today', '/goals', '/sessions', '/settings']) {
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
  await page.getByRole('link', { name: 'Open today' }).click();

  const modes = page.getByRole('navigation', { name: 'Workspace' });
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  const dock = page.getByRole('region', { name: 'Focus session' });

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

  await dock.getByRole('link', { name: 'Sessions' }).click();
  await expect(page).toHaveURL('/sessions');
  await expect(dock.getByRole('link', { name: 'Sessions' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(modes.locator('[aria-current]')).toHaveCount(0);
  await expect(sidebar.getByRole('heading', { name: 'Time by goal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Timelapse gallery' })).toBeVisible();

  await modes.getByRole('link', { name: 'Calendar' }).click();
  await expect(page).toHaveURL('/today');
});

test('the header has date controls on the left and both switchers on the right', async ({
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
  const settings = await boxOf(page.getByRole('link', { name: 'Settings' }));
  expect(views.x + views.width).toBeLessThan(modes.x);
  expect(modes.x + modes.width).toBeLessThan(settings.x);
  expect(width - (settings.x + settings.width)).toBeLessThanOrEqual(12);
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

test('the account controls sit at the bottom of the sidebar', async ({ page }) => {
  await openCalendar(page);
  const signOut = await boxOf(page.getByRole('button', { name: 'Sign out' }));

  expect((page.viewportSize()?.height ?? 0) - (signOut.y + signOut.height)).toBeLessThanOrEqual(16);
});

test('the dock floats over a canvas that reaches the bottom of the window', async ({ page }) => {
  for (const path of ['/today', '/goals', '/sessions']) {
    await page.goto(path);
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const main = await boxOf(page.getByRole('main'));
    const dock = await boxOf(page.getByRole('region', { name: 'Focus session' }));

    expect(main.y + main.height).toBe(viewport.height);
    expect(viewport.height - (dock.y + dock.height)).toBe(40);
    expect(dock.height).toBeLessThanOrEqual(72);
    expect(Math.abs(dock.x + dock.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
    expect(dock.y).toBeGreaterThan(main.y);
  }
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

    for (const path of ['/today', '/goals', '/sessions']) {
      await page.goto(path);
      const dock = await boxOf(page.getByRole('region', { name: 'Focus session' }));
      expect(dock.x).toBeGreaterThanOrEqual(0);
      expect(dock.x + dock.width).toBeLessThanOrEqual(width);
      expect(dock.height).toBeLessThanOrEqual(72);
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
