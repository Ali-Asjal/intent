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
  await expect(goal).toContainText('No milestones yet.');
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
