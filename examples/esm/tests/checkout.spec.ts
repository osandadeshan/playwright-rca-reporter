import { expect, test } from '@playwright/test';
import { mockApp } from './support/app';

test.describe('Checkout', () => {
  test.beforeEach(async ({ page }) => {
    await mockApp(page);
    await page.goto('/');
  });

  test('shows the shop heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  });

  test('buy button is visible', async ({ page }) => {
    await expect(page.getByTestId('buy-btn')).toBeVisible(); // locator changed
  });

  test('clicking buy works', async ({ page }) => {
    await page.getByTestId('buy-btn').click(); // locator changed
  });

  test('total shows the discounted price', async ({ page }) => {
    await expect(page.locator('#total')).toHaveText('Total: $42.00'); // copy changed
  });

  test('lists five rows', async ({ page }) => {
    await expect(page.locator('.row')).toHaveCount(5); // only three now
  });

  test('item button is unique', async ({ page }) => {
    await page.getByRole('button', { name: 'Item' }).click(); // strict mode violation
  });

  test('save button can be clicked', async ({ page }) => {
    await page.getByRole('button', { name: 'Save' }).click(); // disabled
  });
});
