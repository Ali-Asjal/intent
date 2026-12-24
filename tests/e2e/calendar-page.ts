import type { Locator, Page } from '@playwright/test';

const hour = 48;

export const column = (page: Page, day: string) =>
  page.getByRole('main').getByRole('group', { name: day, exact: true });

/** The point on screen for a time in a day's column. */
export async function pointAt(day: Locator, time: number) {
  const box = await day.boundingBox();
  if (!box) throw new Error('The day is not on screen');
  return { x: box.x + box.width / 2, y: box.y + time * hour };
}

export async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  // dnd-kit swallows clicks for 50ms after a drag, faster than any person can click.
  await page.waitForTimeout(100);
}
