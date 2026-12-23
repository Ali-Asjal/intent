import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseView, continueAsGuest } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

const hour = 48;

// 22 December 2026 is a Tuesday.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T09:30:00'));
  await continueAsGuest(page);
  await expect(page.getByRole('heading', { level: 1, name: /\d/ })).toBeVisible();
});

const column = (page: Page, day: string) =>
  page.getByRole('main').getByRole('group', { name: day, exact: true });
const blockNamed = (page: Page, title: string) =>
  page.getByRole('main').getByRole('button', { name: new RegExp(`^${title},`) });

/** The point on screen for a time in a day's column. */
async function pointAt(day: Locator, time: number) {
  const box = await day.boundingBox();
  if (!box) throw new Error('The day is not on screen');
  return { x: box.x + box.width / 2, y: box.y + time * hour };
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  // dnd-kit swallows clicks for 50ms after a drag, faster than any person can click.
  await page.waitForTimeout(100);
}

async function createByDragging(page: Page, title: string, from: number, to: number) {
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, from), await pointAt(day, to));
  await page.getByRole('button', { name: 'More options' }).click();
  const dialog = page.getByRole('dialog', { name: 'New block' });
  await dialog.getByLabel('Title').fill(title);
  return dialog;
}

test('the current time is marked on today only', async ({ page }) => {
  const line = page.getByTestId('now-line');
  await expect(line).toContainText('Current time 09:30');
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(line).toHaveCount(0);
});

test('events and tasks can be added straight from the grid, and tasks ticked off', async ({
  page,
}) => {
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, 10), await pointAt(day, 11));
  const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
  await expect(quickAdd.getByLabel('Title')).toBeFocused();
  await expect(quickAdd).toContainText('10:00 – 11:00');
  await expect(quickAdd.getByRole('button', { name: 'Event' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await quickAdd.getByLabel('Title').fill('Standup');
  await page.keyboard.press('Enter');
  await expect(blockNamed(page, 'Standup')).toHaveAccessibleName(/Event/);

  // A click gives an hour. A task is a new milestone on the chosen goal.
  const spot = await pointAt(day, 13.1);
  await page.mouse.click(spot.x, spot.y);
  await quickAdd.getByRole('button', { name: 'Task' }).click();
  await quickAdd.getByLabel('Title').fill('Write the docs');
  await quickAdd.getByLabel('Goal').selectOption('Ship a portfolio project');
  await quickAdd.getByRole('radio', { name: 'Orange' }).check();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await quickAdd.getByRole('button', { name: 'Save' }).click();
  await expect(quickAdd).toHaveCount(0);
  await expect(blockNamed(page, 'Write the docs')).toHaveClass(/bg-orange-400/);

  const done = page.getByRole('button', { name: /^Done: Write the docs/ });
  await done.click();
  await expect(done).toHaveAttribute('aria-pressed', 'true');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'Goals' }).click();
  await expect(page.getByRole('checkbox', { name: /Write the docs/ })).toBeChecked();
  await page.getByRole('link', { name: 'Calendar' }).click();

  // Escape leaves nothing behind.
  await page.getByRole('button', { name: 'Add an all-day block on Tue 22 Dec' }).click();
  await expect(quickAdd).toContainText('All day');
  await page.keyboard.press('Escape');
  await expect(quickAdd).toHaveCount(0);
  await expect(page.getByTestId('preview')).toHaveCount(0);
});

test('the quick add card stays on screen in both views', async ({ page }) => {
  const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
  for (const [width, height] of [
    [1280, 720],
    [800, 600],
    [390, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const view of ['Day', 'Week'] as const) {
      await chooseView(page, view);
      const day = column(page, 'Tue 22 Dec');
      // A click near the top of what is showing, and one near the bottom.
      // The header wraps on narrow windows, so measure where the hours begin.
      const allDay = await page.getByRole('group', { name: 'All day, Tue 22 Dec' }).boundingBox();
      if (!allDay) throw new Error('No all-day row');
      for (const y of [allDay.y + allDay.height + 20, height - 130]) {
        const box = await day.boundingBox();
        if (!box) throw new Error('The day is not on screen');
        await page.mouse.click(box.x + box.width / 2, y);
        await quickAdd.getByRole('button', { name: 'Task' }).click();
        await expect
          .poll(async () => {
            const card = await quickAdd.boundingBox();
            if (!card) return 'missing';
            const inside =
              card.x >= 0 &&
              card.y >= 0 &&
              card.x + card.width <= width &&
              card.y + card.height <= height;
            return inside ? 'inside' : JSON.stringify(card);
          })
          .toBe('inside');
        await page.keyboard.press('Escape');
        await expect(quickAdd).toHaveCount(0);
      }
    }
  }
});

test('a block can be dragged out, moved and resized', async ({ page }) => {
  const dialog = await createByDragging(page, 'Write', 10, 11.5);
  await expect(dialog.getByLabel('Time')).toHaveValue('10:00');
  await expect(dialog.getByLabel('Length')).toHaveValue('90');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();

  const block = blockNamed(page, 'Write');
  await expect(block).toContainText('10:00 – 11:30');

  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await expect(block).toContainText('12:00 – 13:30');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const handle = page.getByTestId('resize-handle');
  const box = await handle.boundingBox();
  if (!box) throw new Error('No resize handle');
  await drag(
    page,
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    await pointAt(day, 14.5),
  );
  await expect(block).toContainText('12:00 – 14:30');

  await page.reload();
  await expect(block).toContainText('12:00 – 14:30');
});

test('blocks can be added, moved and resized with the keyboard', async ({ page }) => {
  await page.getByRole('application', { name: /Tue 22 Dec/ }).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'More options' }).click();
  const dialog = page.getByRole('dialog', { name: 'New block' });
  await expect(dialog.getByLabel('Time')).toHaveValue('09:15');
  await expect(dialog.getByLabel('Length')).toHaveValue('75');
  await dialog.getByLabel('Title').fill('Read');
  await dialog.getByRole('button', { name: 'Save' }).click();

  const block = blockNamed(page, 'Read');
  await block.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(page.getByTestId('preview')).toContainText('09:30 – 11:00');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('preview')).toHaveCount(0);
  await expect(block).toContainText('09:15 – 10:30');

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(block).toContainText('09:30 – 10:45');
  await expect(block).toBeFocused();

  // Without a pending move, Enter opens the block.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Read' })).toBeVisible();
});

test('a repeat can be changed for one day or from a day onwards', async ({ page }) => {
  const dialog = await createByDragging(page, 'Gym', 10, 11);
  await dialog.getByLabel('Repeat').selectOption('Daily');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await chooseView(page, 'Week');
  const blocks = blockNamed(page, 'Gym');
  // Tuesday to Sunday.
  await expect(blocks).toHaveCount(6);

  const wednesday = column(page, 'Wed 23 Dec');
  await drag(page, await pointAt(wednesday, 10.5), await pointAt(wednesday, 13.5));
  await page.getByRole('button', { name: 'This event' }).click();
  await expect(blocks.filter({ hasText: '13:00 – 14:00' })).toHaveCount(1);
  await expect(blocks.filter({ hasText: '10:00 – 11:00' })).toHaveCount(5);

  const friday = column(page, 'Fri 25 Dec');
  await drag(page, await pointAt(friday, 10.5), await pointAt(friday, 15.5));
  await page.getByRole('button', { name: 'This and following events' }).click();
  await expect(blocks.filter({ hasText: '15:00 – 16:00' })).toHaveCount(3);
  await expect(blocks.filter({ hasText: '10:00 – 11:00' })).toHaveCount(2);

  await column(page, 'Sat 26 Dec').getByRole('button', { name: /^Gym,/ }).click();
  await page.getByRole('button', { name: 'Delete this event' }).click();
  await expect(blocks).toHaveCount(5);
});

test('a weekday repeat only lets one day move to another', async ({ page }) => {
  const dialog = await createByDragging(page, 'Standup', 10, 11);
  await dialog.getByLabel('Repeat').selectOption('weekdays');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await chooseView(page, 'Week');

  const tuesday = column(page, 'Tue 22 Dec').getByRole('button', { name: /^Standup,/ });
  await expect(tuesday).toBeVisible();
  await drag(
    page,
    await pointAt(column(page, 'Tue 22 Dec'), 10.5),
    await pointAt(column(page, 'Sat 26 Dec'), 10.5),
  );
  await expect(page.getByRole('button', { name: 'All events' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'This and following events' })).toBeDisabled();
  await page.getByRole('button', { name: 'This event' }).click();

  await expect(column(page, 'Sat 26 Dec').getByRole('button', { name: /^Standup,/ })).toBeVisible();
  await expect(tuesday).toHaveCount(0);
  await expect(column(page, 'Wed 23 Dec').getByRole('button', { name: /^Standup,/ })).toBeVisible();
});

test('the view menu opens on hover and offers a month', async ({ page }) => {
  // The month is still loading when the block is saved, which must not hide the new block.
  let held = false;
  await page.route('**/api/v1/blocks?from=2026-11-30*', async (route) => {
    if (held) return route.continue();
    held = true;
    // Answered now, from before the save, but delivered late.
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    // The page drops this request once it asks again.
    await route.fulfill({ response }).catch(() => undefined);
  });
  await page.getByRole('button', { name: 'Day view' }).hover();
  const month = page.getByRole('menuitemradio', { name: 'Month' });
  await expect(month).toBeVisible();
  // Clicking the button that hovering opened must not close the menu again.
  await page.getByRole('button', { name: 'Day view' }).click();
  await month.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('December 2026');

  await column(page, 'Thu 24 Dec').click({ position: { x: 10, y: 90 } });
  const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
  await quickAdd.getByLabel('Title').fill('Wrap presents');
  await page.keyboard.press('Enter');
  const chip = blockNamed(page, 'Wrap presents');
  await expect(chip).toHaveAccessibleName(/All day, Thu 24 Dec, Event/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const from = await chip.boundingBox();
  const to = await column(page, 'Tue 29 Dec').boundingBox();
  if (!from || !to) throw new Error('The month is not on screen');
  await drag(
    page,
    { x: from.x + 10, y: from.y + from.height / 2 },
    { x: to.x + to.width / 2, y: to.y + 60 },
  );
  await expect(chip).toHaveAccessibleName(/Tue 29 Dec/);

  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('January 2027');
  await page.getByRole('button', { name: 'Show Friday 1 January' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Fri 1 Jan');
});

test('several days can be selected in the month, giving one block', async ({ page }) => {
  await chooseView(page, 'Month');
  const middle = async (day: string) => {
    const box = await column(page, day).boundingBox();
    if (!box) throw new Error('The day is not on screen');
    return { x: box.x + box.width / 2, y: box.y + box.height - 8 };
  };

  // Backwards and across two weeks, which must work the same.
  await drag(page, await middle('Tue 29 Dec'), await middle('Fri 25 Dec'));
  const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
  await expect(quickAdd).toContainText('Fri 25 Dec to Tue 29 Dec, All day');
  await quickAdd.getByLabel('Title').fill('Holiday');
  await page.keyboard.press('Enter');

  // One block, drawn as a bar in each week it touches.
  const bars = blockNamed(page, 'Holiday');
  await expect(bars).toHaveCount(2);
  await expect(bars.first()).toHaveAccessibleName(/Fri 25 Dec to Tue 29 Dec/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Picked up by its second day and moved a week earlier, it keeps its length.
  const box = await bars.first().boundingBox();
  const saturday = await middle('Sat 26 Dec');
  if (!box) throw new Error('No bar');
  await drag(page, { x: saturday.x, y: box.y + box.height / 2 }, await middle('Sat 19 Dec'));
  // Friday to Tuesday again, so still a bar in two weeks.
  await expect(bars.first()).toHaveAccessibleName(/Fri 18 Dec to Tue 22 Dec/);
  await expect(bars).toHaveCount(2);

  await chooseView(page, 'Week');
  await expect(bars).toHaveAccessibleName(/Fri 18 Dec to Tue 22 Dec/);
  await bars.click();
  const dialog = page.getByRole('dialog', { name: 'Holiday' });
  await dialog.getByLabel('Ends on').fill('2026-12-23');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(bars).toHaveAccessibleName(/Fri 18 Dec to Wed 23 Dec/);
});

test('days can be dragged across in the week, and the view is remembered', async ({ page }) => {
  await chooseView(page, 'Week');
  const middle = async (day: string) => {
    const box = await page.getByRole('group', { name: `All day, ${day}` }).boundingBox();
    if (!box) throw new Error('No all-day cell');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  await drag(page, await middle('Wed 23 Dec'), await middle('Fri 25 Dec'));
  const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
  await expect(quickAdd).toContainText('Wed 23 Dec to Fri 25 Dec, All day');
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Goals' }).click();
  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(page.getByRole('button', { name: 'Week view' })).toBeVisible();

  await page.getByRole('main').getByRole('button', { name: 'Thu 24 Dec', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Day Thu 24 Dec');
});

test('a goal leaves only its own entries behind when deleted', async ({ page }) => {
  const day = column(page, 'Tue 22 Dec');
  const spot = await pointAt(day, 10);
  await page.mouse.click(spot.x, spot.y);
  const quickAdd = page.getByRole('dialog', { name: 'Quick add' });
  await quickAdd.getByRole('button', { name: 'Task' }).click();
  await quickAdd.getByLabel('Title').fill('Stretch');
  await quickAdd.getByLabel('Goal').selectOption('Run a 10K');
  await quickAdd.getByRole('button', { name: 'Save' }).click();
  await expect(blockNamed(page, 'Stretch')).toBeVisible();

  await page.getByRole('link', { name: 'Goals' }).click();
  await page.getByRole('button', { name: 'Delete Run a 10K' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
  await expect(page.getByRole('article', { name: 'Run a 10K' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /\d/ })).toBeVisible();
  await expect(blockNamed(page, 'Stretch')).toHaveCount(0);
  await expect(page.getByRole('complementary')).not.toContainText('Run 5 km');
});

test('a new block shows even if its calendar was switched off', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'Events' }).uncheck();
  const dialog = await createByDragging(page, 'Call', 10, 11);
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(blockNamed(page, 'Call')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Events' })).toBeChecked();
});

test('calendars can be switched off, and the choice is remembered', async ({ page }) => {
  const dialog = await createByDragging(page, 'Lunch', 12, 13);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(blockNamed(page, 'Lunch')).toBeVisible();

  const events = page.getByRole('checkbox', { name: 'Events' });
  await events.uncheck();
  await expect(blockNamed(page, 'Lunch')).toHaveCount(0);
  await page.reload();
  await expect(events).not.toBeChecked();
  await expect(blockNamed(page, 'Lunch')).toHaveCount(0);
  await events.check();
  await expect(blockNamed(page, 'Lunch')).toBeVisible();
});

test('the sidebar adds blocks, jumps to dates and follows the Horizon', async ({ page }) => {
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(sidebar.getByRole('list', { name: 'Later' })).toContainText('Run 5 km');
  await sidebar.getByRole('button', { name: 'New block' }).click();
  const dialog = page.getByRole('dialog', { name: 'New block' });
  await dialog.getByLabel('Title').fill('Demo day');
  await dialog.getByLabel('Date').fill('2026-12-23');
  await dialog.getByLabel('Show in Horizon').check();
  await dialog.getByRole('button', { name: 'Save' }).click();

  const tomorrow = sidebar.getByRole('list', { name: 'Tomorrow' });
  await tomorrow.getByRole('button', { name: /Demo day/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Wed 23 Dec');
  await expect(blockNamed(page, 'Demo day')).toBeVisible();

  await sidebar.getByRole('button', { name: 'Go to Friday 25 December' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Fri 25 Dec');
});
