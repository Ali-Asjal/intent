import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { continueAsGuest } from './guest';

test.use({ storageState: { cookies: [], origins: [] } });

// The screen updates before the server replies, so wait for the reply before reloading.
const orderSaved = (page: Page) =>
  page.waitForResponse((response) => response.url().endsWith('/order') && response.ok());

test.beforeEach(async ({ page }) => {
  await continueAsGuest(page);
  await page.goto('/goals');
  await expect(page.getByRole('article')).toHaveCount(2);
});

test('a goal can be created, given milestones and completed', async ({ page }) => {
  await page.getByRole('button', { name: 'New goal' }).click();
  const form = page.getByRole('form', { name: 'New goal' });
  await form.getByLabel('Title').fill('Learn to cook');
  await form.getByLabel('Why it matters (optional)').fill('Eat better');
  await form.getByRole('button', { name: 'Create goal' }).click();

  const goal = page.getByRole('article', { name: 'Learn to cook' });
  // Having none needs no saying.
  await expect(goal).not.toContainText(/No milestones/i);
  await expect(goal.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New goal' })).toBeFocused();

  // There is only a button until it is used. Escape folds the form away again.
  const addFirst = goal.getByRole('button', { name: 'Add milestone' });
  await expect(goal.getByRole('textbox', { name: 'New milestone' })).toHaveCount(0);
  await addFirst.click();
  await page.keyboard.press('Escape');
  await expect(addFirst).toBeFocused();
  await addFirst.click();
  await expect(goal.getByRole('textbox', { name: 'New milestone' })).toBeFocused();

  for (const title of ['Knife skills', 'Five dinners']) {
    await goal.getByRole('textbox', { name: 'New milestone' }).fill(title);
    await goal.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(goal.getByRole('checkbox', { name: title })).toBeVisible();
  }
  // `click`, not `check`: the tick appears a moment later, once the cached goals are updated.
  await goal.getByRole('checkbox', { name: 'Knife skills' }).click();
  await expect(goal).toContainText('1 of 2 milestones');

  // Having milestones doesn't keep the form open.
  await goal.getByRole('button', { name: 'Cancel' }).click();
  await expect(addFirst).toBeFocused();
  await expect(goal.getByRole('textbox', { name: 'New milestone' })).toHaveCount(0);

  // Pick up with Space, move with the arrow keys, drop with Space.
  const saved = orderSaved(page);
  await goal.getByRole('button', { name: 'Reorder Five dinners' }).press('Space');
  await expect(page.getByText('Picked up Five dinners')).toBeAttached();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByText('Five dinners is at position 1 of 2.')).toBeAttached();
  await page.keyboard.press('Space');
  const milestones = goal.getByRole('list').getByRole('checkbox');
  await expect(milestones.first()).toHaveAccessibleName('Five dinners');

  await saved;
  await page.reload();
  await expect(milestones.first()).toHaveAccessibleName('Five dinners');
  await expect(goal.getByRole('checkbox', { name: 'Knife skills' })).toBeChecked();

  await goal.getByRole('combobox', { name: 'Status' }).selectOption('Completed');
  await expect(goal).toHaveCount(0);
  await page.getByRole('button', { name: 'Completed' }).click();
  await expect(goal).toBeVisible();
});

test('milestones can be dragged, or moved by clicking the handle', async ({ page }) => {
  const goal = page.getByRole('article', { name: 'Ship a portfolio project' });
  const names = goal.getByRole('list').getByRole('checkbox');
  const handle = goal.getByRole('button', { name: 'Reorder Put it online' });

  const from = await handle.boundingBox();
  const to = await goal
    .getByRole('button', { name: 'Reorder Sketch the main screens' })
    .boundingBox();
  if (!from || !to) throw new Error('The handles are not on screen');
  let saved = orderSaved(page);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(names.first()).toHaveAccessibleName(/Put it online/);
  // Dropping must not count as a click on the handle.
  await expect(page.getByRole('button', { name: 'Move down' })).toHaveCount(0);
  await saved;
  await page.reload();
  await expect(names.first()).toHaveAccessibleName(/Put it online/);

  saved = orderSaved(page);
  await handle.click();
  await page.getByRole('button', { name: 'Move down' }).click();
  await expect(names.nth(1)).toHaveAccessibleName(/Put it online/);
  await saved;
});

test('goals can be reordered, edited and deleted by keyboard', async ({ page }) => {
  const goals = page.getByRole('article');
  const saved = orderSaved(page);
  await page.getByRole('button', { name: 'Move Run a 10K up' }).press('Enter');
  await expect(goals.first()).toHaveAccessibleName('Run a 10K');
  await saved;
  await page.reload();
  await expect(goals.first()).toHaveAccessibleName('Run a 10K');

  await page.getByRole('button', { name: 'Edit Run a 10K' }).press('Enter');
  const form = page.getByRole('form', { name: 'Edit Run a 10K' });
  await form.getByLabel('Title').fill('Run a half marathon');
  await form.getByLabel('Title').press('Enter');
  const edit = page.getByRole('button', { name: 'Edit Run a half marathon' });
  await expect(edit).toBeFocused();

  await page.getByRole('button', { name: 'Delete Run a half marathon' }).press('Enter');
  const confirm = page.getByRole('group', {
    name: 'Delete this goal, its milestones and their calendar entries?',
  });
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(goals).toHaveCount(1);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`goals and the goal form have no accessibility violations in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.getByRole('button', { name: 'New goal' }).click();

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

const chooseLayout = async (page: Page, layout: string) => {
  await page.getByRole('button', { name: / layout$/ }).press('Enter');
  await page.getByRole('menuitemradio', { name: layout }).press('Enter');
  await expect(page.getByRole('button', { name: `${layout} layout` })).toBeFocused();
};

test('goals can be laid out in several ways, and the choice is remembered', async ({ page }) => {
  const first = page.getByRole('article', { name: 'Ship a portfolio project' });
  const second = page.getByRole('article', { name: 'Run a 10K' });
  const placeOf = async (card: typeof first) => {
    const box = await card.boundingBox();
    if (!box) throw new Error('The goal is not on screen');
    return box;
  };
  expect((await placeOf(second)).x).toBe((await placeOf(first)).x);

  await chooseLayout(page, 'Grid');
  expect((await placeOf(second)).x).toBeGreaterThan((await placeOf(first)).x);
  expect((await placeOf(second)).y).toBe((await placeOf(first)).y);

  // One line each, which opens into the whole card and folds away again.
  await chooseLayout(page, 'Compact');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Compact layout' })).toBeVisible();
  expect((await placeOf(first)).height).toBeLessThan(80);
  await first.getByRole('button').press('Enter');
  await expect(first.getByRole('checkbox', { name: /Put it online/ })).toBeVisible();
  const fold = first.getByRole('button', { name: 'Fold Ship a portfolio project' });
  await expect(fold).toBeFocused();
  await fold.press('Enter');
  await expect(first.getByRole('checkbox')).toHaveCount(0);
  await expect(first.getByRole('button')).toBeFocused();

  // Every status has a column, so a goal that changes moves to another.
  await chooseLayout(page, 'Board');
  await expect(page.getByRole('list', { name: 'Active goals' }).getByRole('article')).toHaveCount(
    2,
  );
  await second.getByRole('combobox', { name: 'Status' }).selectOption('Paused');
  await expect(
    page.getByRole('list', { name: 'Paused goals' }).getByRole('article', { name: 'Run a 10K' }),
  ).toBeVisible();
});

test('every layout is accessible', async ({ page }) => {
  for (const layout of ['Grid', 'Compact', 'Board']) {
    await chooseLayout(page, layout);
    expect((await new AxeBuilder({ page }).analyze()).violations, layout).toEqual([]);
  }
});

test('the buttons beside a milestone say what they do', async ({ page }) => {
  const goal = page.getByRole('article', { name: 'Ship a portfolio project' });
  for (const [button, words] of [
    ['Start session: Put it online', 'Start session'],
    ['Add to calendar: Put it online', 'Add to calendar'],
    ['Edit Put it online', 'Edit'],
    ['Delete Put it online', 'Delete'],
  ] as const) {
    await goal.getByRole('button', { name: button }).hover();
    await expect(page.getByRole('tooltip', { name: words, exact: true })).toBeAttached();
  }
});

test('a milestone can be repeated at weekends', async ({ page }) => {
  await page
    .getByRole('article', { name: 'Run a 10K' })
    .getByRole('button', { name: 'Add to calendar: Run 5 km without stopping' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add to calendar' });
  await dialog
    .getByLabel('Repeat', { exact: true })
    .selectOption('Every weekend (Saturday and Sunday)');
  const sent = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/v1/blocks'),
  );
  await dialog.getByRole('button', { name: 'Save' }).click();
  expect((await sent).postDataJSON()).toMatchObject({ repeat: 'weekends' });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('what can be done with a milestone is behind its pencil', async ({ page }) => {
    const goal = page.getByRole('article', { name: 'Ship a portfolio project' });
    await expect(goal.getByRole('button', { name: /^Start session: / })).toHaveCount(0);

    // The goal has its own, with the ways to move it.
    await goal.getByRole('button', { name: 'Edit Ship a portfolio project' }).tap();
    await expect(page.getByRole('button', { name: /^Move down: Ship/ })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');

    const pencil = goal.getByRole('button', { name: 'Edit Put it online' });
    await pencil.tap();
    const menu = page.getByRole('dialog', { name: 'Actions for Put it online' });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // A window opened from the menu goes back to where the menu was opened.
    await menu.getByRole('button', { name: 'Add to calendar: Put it online' }).tap();
    const calendar = page.getByRole('dialog', { name: 'Add to calendar' });
    await calendar.getByRole('button', { name: 'Save' }).tap();
    await expect(calendar).toBeHidden();
    await expect(menu).toBeHidden();
    await expect(goal).toContainText('Planned');

    await pencil.tap();
    await menu.getByRole('button', { name: 'Edit milestone' }).tap();
    const form = page.getByRole('form', { name: 'Edit Put it online' });
    await form.getByLabel('Milestone title').fill('Go live');
    await form.getByRole('button', { name: 'Save' }).tap();
    await expect(goal.getByRole('checkbox', { name: /Go live/ })).toBeVisible();

    await goal.getByRole('button', { name: 'Edit Go live' }).tap();
    await page.getByRole('button', { name: 'Delete Go live' }).tap();
    await page
      .getByRole('group', { name: 'Delete this milestone and its calendar entries?' })
      .getByRole('button', { name: 'Delete' })
      .tap();
    await expect(goal.getByRole('checkbox', { name: /Go live/ })).toHaveCount(0);
  });

  test('a session can be started from the menu', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit Put it online' }).tap();
    await page.getByRole('button', { name: 'Start session: Put it online' }).tap();
    await page.getByRole('button', { name: 'Start timer only' }).tap();
    await expect(page.getByRole('dialog', { name: 'Put it online' })).toBeVisible();
  });
});

test('a long choice stays on one line in its box', async ({ page }) => {
  const title = 'Write the whole of the second draft before the end of the winter holidays';
  await page.getByRole('button', { name: 'New goal' }).click();
  const form = page.getByRole('form', { name: 'New goal' });
  await form.getByLabel('Title').fill(title);
  await form.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.getByRole('article', { name: title })).toBeVisible();

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/today');
    await page.getByRole('button', { name: 'New block' }).last().click();
    const goal = page.getByRole('dialog', { name: 'New block' }).getByLabel('Goal');
    const box = await goal.boundingBox();
    if (!box) throw new Error('No list of goals');
    // Just inside and outside its top and bottom edges, where only a second line would reach.
    const edges = () =>
      Promise.all(
        [box.y - 6, box.y + box.height - 5].map((y) =>
          page.screenshot({ clip: { x: box.x + 8, y, width: box.width - 16, height: 11 } }),
        ),
      );
    const before = await edges();
    await goal.selectOption(title);
    const after = await edges();
    expect(
      after.map((edge, index) => before[index]?.equals(edge)),
      `at ${String(width)}px`,
    ).toEqual([true, true]);
    expect((await goal.boundingBox())?.width).toBe(box.width);
  }
});
