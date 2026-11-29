import { expect, test } from '@playwright/test';
import { mockApp } from './support/app';

test.describe('Visual', () => {
  test('home page screenshot has a baseline', async ({ page }) => {
    await mockApp(page);
    await page.goto('/');
    await expect(page).toHaveScreenshot('home.png'); // no baseline committed
  });

  test('greeting text matches snapshot', async ({ page }) => {
    await mockApp(page);
    await page.goto('/');
    expect(await page.locator('h1').textContent()).toMatchSnapshot('greeting.txt'); // baseline says "Welcome"
  });
});
