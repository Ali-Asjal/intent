import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { column, drag, pointAt } from './calendar-page';
import { chooseView, continueAsGuest } from './guest';

// How the calendar behaves while the server is slow, failing or not yet asked.

test.use({ storageState: { cookies: [], origins: [] } });

// 22 December 2026 is a Tuesday.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T09:30:00'));
  await continueAsGuest(page);
  await expect(page.getByRole('heading', { level: 1, name: /\d/ })).toBeVisible();
});

const blockNamed = (page: Page, title: string) =>
  page.getByRole('main').getByRole('button', { name: new RegExp(`^${title},`) });
const quickAdd = (page: Page) => page.getByRole('dialog', { name: 'Quick add' });
/** Short enough to fail if anything waits for a delayed reply. */
const atOnce = { timeout: 700 };
const delay = 2000;

async function addBlock(page: Page, title: string, from: number, to: number) {
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, from), await pointAt(day, to));
  await quickAdd(page).getByLabel('Title').fill(title);
  await page.keyboard.press('Enter');
  await expect(blockNamed(page, title)).toBeVisible(atOnce);
}

/** Holds back every change, though not what is read. */
async function slowDown(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    if (route.request().method() !== 'GET') await new Promise((done) => setTimeout(done, delay));
    await route.continue().catch(() => undefined);
  });
}

const settled = (page: Page) => page.unrouteAll({ behavior: 'wait' });

test('changes show at once, even to a block that is still being saved', async ({ page }) => {
  await slowDown(page);
  await addBlock(page, 'Write', 10, 11);
  const block = blockNamed(page, 'Write');
  const day = column(page, 'Tue 22 Dec');

  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await expect(block).toContainText('12:00 – 13:00', atOnce);
  // Never in both places.
  await expect(block).toHaveCount(1);
  await expect(page.getByTestId('preview')).toHaveCount(0);

  await drag(page, await pointAt(day, 12.5), await pointAt(day, 14.5));
  await expect(block).toContainText('14:00 – 15:00', atOnce);

  // The three changes are sent in order.
  const saved = page.waitForResponse(
    async (reply) => reply.url().includes('/blocks?') && (await reply.text()).includes('"Write"'),
    { timeout: 15_000 },
  );
  await saved;
  await expect(block).toContainText('14:00 – 15:00');
  await settled(page);
  await page.reload();
  await expect(block).toContainText('14:00 – 15:00');
});

test('a slow save does not close the question about another block', async ({ page }) => {
  await addBlock(page, 'Write', 10, 11);
  const day = column(page, 'Tue 22 Dec');
  const spot = await pointAt(day, 13);
  await page.mouse.click(spot.x, spot.y);
  await quickAdd(page).getByRole('button', { name: 'More options' }).click();
  const form = page.getByRole('dialog', { name: 'New block' });
  await form.getByLabel('Title').fill('Gym');
  await form.getByLabel('Repeat').selectOption('daily');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(blockNamed(page, 'Gym')).toBeVisible();

  await slowDown(page);
  await drag(page, await pointAt(day, 10.5), await pointAt(day, 11.5));
  await drag(page, await pointAt(day, 13.5), await pointAt(day, 15.5));
  const question = page.getByRole('group', { name: 'Apply to' });
  await expect(question).toBeVisible();
  // Past the reply to the first change.
  await page.waitForTimeout(delay + 500);
  await question.getByRole('button', { name: 'All events' }).click();

  await expect(blockNamed(page, 'Gym')).toContainText('15:00 – 16:00', atOnce);
  await expect(blockNamed(page, 'Write')).toContainText('11:00 – 12:00');
  await settled(page);
  // A reload before the last reply sends the changes again, which can outlast the check below.
  await expect
    .poll(() => page.evaluate(() => window.sessionStorage.getItem('intent:outbox')))
    .toBeNull();
  await page.reload();
  await expect(blockNamed(page, 'Gym')).toContainText('15:00 – 16:00');
  await expect(blockNamed(page, 'Write')).toContainText('11:00 – 12:00');
});

test('a change that fails is put back and can be tried again', async ({ page }) => {
  await addBlock(page, 'Write', 10, 11);
  const block = blockNamed(page, 'Write');
  const day = column(page, 'Tue 22 Dec');
  await page.route('**/api/v1/blocks/*', (route) => route.abort());

  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await expect(page.getByText('That change could not be saved.', { exact: true })).toBeVisible();
  await expect(block).toContainText('10:00 – 11:00');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.unroute('**/api/v1/blocks/*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(block).toContainText('12:00 – 13:00', atOnce);
});

test('changes that fail together are tried again together', async ({ page }) => {
  await page.route('**/api/v1/blocks**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.abort(),
  );
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, 10), await pointAt(day, 11));
  await quickAdd(page).getByLabel('Title').fill('Write');
  await page.keyboard.press('Enter');
  await expect(page.getByText('That change could not be saved.', { exact: true })).toBeVisible();
  await expect(blockNamed(page, 'Write')).toHaveCount(0);

  await drag(page, await pointAt(day, 13), await pointAt(day, 14));
  await quickAdd(page).getByLabel('Title').fill('Read');
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 changes could not be saved.', { exact: true })).toBeVisible();

  await page.unrouteAll();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(blockNamed(page, 'Write')).toBeVisible(atOnce);
  await expect(blockNamed(page, 'Read')).toBeVisible(atOnce);
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(blockNamed(page, 'Write')).toBeVisible();
  await expect(blockNamed(page, 'Read')).toBeVisible();
});

test('moving and deleting can be undone', async ({ page }) => {
  await addBlock(page, 'Write', 10, 11);
  const block = blockNamed(page, 'Write');
  const day = column(page, 'Tue 22 Dec');
  const undo = page.getByRole('button', { name: 'Undo' });

  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await expect(
    page.getByText('“Write” is now Tue 22 Dec, 12:00 – 13:00', { exact: true }),
  ).toBeVisible();
  await undo.click();
  await expect(block).toContainText('10:00 – 11:00', atOnce);

  let deletes = 0;
  page.on('request', (request) => {
    if (request.method() === 'DELETE') deletes += 1;
  });
  await block.click();
  const card = page.getByRole('dialog', { name: 'Write' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await card.getByRole('button', { name: 'Delete' }).click();
  await expect(block).toHaveCount(0, atOnce);
  await undo.click();
  await expect(block).toBeVisible(atOnce);
  expect(deletes).toBe(0);

  // Leaving before the message goes away still deletes it.
  await block.click();
  await card.getByRole('button', { name: 'Delete' }).click();
  await page.reload();
  // Asked of the server, because requests sent while leaving are not reported here.
  // The next page sends what was still waiting one at a time, which can take a while.
  await expect
    .poll(
      async () => {
        const reply = await page.request.get('/api/v1/blocks?from=2026-12-21&to=2026-12-27');
        return reply.text();
      },
      { timeout: 20_000 },
    )
    .toBe('{"blocks":[]}');
  await expect(block).toHaveCount(0);
});

test('changes still waiting when the page is reloaded are not lost', async ({ page }) => {
  await slowDown(page);
  await addBlock(page, 'Write', 10, 11);
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await addBlock(page, 'Read', 15, 16);

  await page.reload();
  await expect(blockNamed(page, 'Write')).toContainText('12:00 – 13:00', { timeout: 15_000 });
  await expect(blockNamed(page, 'Read')).toContainText('15:00 – 16:00', { timeout: 15_000 });
});

test('changes still waiting show as soon as the page is reloaded', async ({ page }) => {
  await addBlock(page, 'Write', 10, 11);
  await addBlock(page, 'Read', 15, 16);
  await page.waitForLoadState('networkidle');
  await slowDown(page);
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await addBlock(page, 'Call', 13, 14);
  await blockNamed(page, 'Read').click();
  await page.getByRole('dialog', { name: 'Read' }).getByRole('button', { name: 'Delete' }).click();

  await page.reload();
  // There as soon as anything is, long before the saves can have finished.
  await expect(blockNamed(page, 'Write')).toBeVisible();
  await expect(blockNamed(page, 'Write')).toContainText('12:00 – 13:00', atOnce);
  await expect(blockNamed(page, 'Read')).toHaveCount(0, atOnce);
  await expect(blockNamed(page, 'Call')).toBeVisible(atOnce);

  // Each is saved once, and nothing comes back.
  await expect
    .poll(() => page.evaluate(() => window.sessionStorage.getItem('intent:outbox')), {
      timeout: 20_000,
    })
    .toBeNull();
  await settled(page);
  await page.reload();
  await expect(blockNamed(page, 'Write')).toContainText('12:00 – 13:00');
  await expect(blockNamed(page, 'Write')).toHaveCount(1);
  await expect(blockNamed(page, 'Call')).toHaveCount(1);
  await expect(blockNamed(page, 'Read')).toHaveCount(0);
});

test('a save that beats the first load stays on screen', async ({ page }) => {
  await addBlock(page, 'Write', 10, 11);
  await page.waitForLoadState('networkidle');
  await slowDown(page);
  const day = column(page, 'Tue 22 Dec');
  await drag(page, await pointAt(day, 10.5), await pointAt(day, 12.5));
  await addBlock(page, 'Read', 15, 16);

  // After the reload, reading takes longer than saving.
  await page.route('**/api/v1/blocks?*', async (route) => {
    await new Promise((done) => setTimeout(done, delay * 2));
    await route.continue().catch(() => undefined);
  });
  const moved = page.waitForResponse((reply) => reply.request().method() === 'PATCH');
  await page.reload();
  await moved;
  await page.waitForTimeout(200);
  await expect(blockNamed(page, 'Write')).toContainText('12:00 – 13:00', atOnce);
  await settled(page);
});

test('clicking away from quick add keeps what was typed, and nothing else', async ({ page }) => {
  const day = column(page, 'Tue 22 Dec');
  const at = async (time: number) => {
    const { x, y } = await pointAt(day, time);
    await page.mouse.click(x, y);
  };
  await at(10);
  await expect(quickAdd(page)).toBeVisible();
  await at(15);
  await expect(quickAdd(page)).toHaveCount(0);

  // Escape means no, even with something typed.
  await at(10);
  await quickAdd(page).getByLabel('Title').fill('Call home');
  await page.keyboard.press('Escape');
  await expect(quickAdd(page)).toHaveCount(0);
  await expect(blockNamed(page, 'Call home')).toHaveCount(0);

  await at(10);
  await quickAdd(page).getByLabel('Title').fill('Call home');
  await at(15);
  await expect(quickAdd(page)).toHaveCount(0);
  await expect(blockNamed(page, 'Call home')).toBeVisible(atOnce);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(blockNamed(page, 'Call home')).toHaveCount(0, atOnce);
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(page.getByTestId('now-line')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(blockNamed(page, 'Call home')).toHaveCount(0);
});

test('Escape drops a drag across empty time', async ({ page }) => {
  const day = column(page, 'Tue 22 Dec');
  const from = await pointAt(day, 10);
  const to = await pointAt(day, 10.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  // Half an hour is too short for two lines, but the time still shows.
  await expect(page.getByTestId('preview')).toContainText('10:00 – 10:30');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('preview')).toHaveCount(0);
  await page.mouse.up();
  await expect(quickAdd(page)).toHaveCount(0);
});

test('moving between weeks keeps the time of day, without waiting', async ({ page }) => {
  await addBlock(page, 'Write', 10, 11);
  await chooseView(page, 'Week');
  await page.waitForLoadState('networkidle');
  const scroller = page.getByRole('main').locator('.overflow-auto').first();
  await scroller.evaluate((element) => {
    element.scrollTop = 333;
  });

  // Nothing more is needed for this month or the next.
  await page.route('**/api/v1/blocks?*', (route) => route.abort());
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('28 Dec');
  await expect(page.getByText('Loading…')).toHaveCount(0);
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(blockNamed(page, 'Write')).toBeVisible(atOnce);
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(333);

  await chooseView(page, 'Day');
  await expect(blockNamed(page, 'Write')).toBeVisible(atOnce);
});
