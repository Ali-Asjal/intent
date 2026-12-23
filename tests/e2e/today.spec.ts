import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function accessibilityViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(wcag).analyze();
  return violations.map((violation) => violation.id);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    // Reduced motion also stops axe from measuring a panel halfway through sliding in.
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } });

    for (const path of ['/', '/today']) {
      test(`${path} has no accessibility violations`, async ({ page }) => {
        await page.goto(path);

        expect(await accessibilityViolations(page)).toEqual([]);
      });
    }

    test('an open panel has no accessibility violations', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/today');
      await page.getByRole('button', { name: 'Goals' }).click();
      await expect(page.getByRole('dialog', { name: 'Goals' })).toBeVisible();

      expect(await accessibilityViolations(page)).toEqual([]);
    });
  });
}

test('a wide window shows all three zones', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Open today' }).click();

  await expect(page.getByRole('heading', { level: 1, name: /^Today \w{3}/ })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Goals' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Horizon' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Goals' })).toBeHidden();
});

test('a narrow window opens the side zones as panels by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/today');
  await expect(page.getByRole('complementary')).toHaveCount(0);

  for (const name of ['Goals', 'Horizon']) {
    const trigger = page.getByRole('button', { name });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});
