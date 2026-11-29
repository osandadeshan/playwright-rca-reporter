import { expect, test } from '@playwright/test';
import { mockApp } from './support/app';

test.describe('Account area', () => {
  test.beforeEach(async ({ page }) => {
    await mockApp(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Log in' }).click(); // button no longer exists
  });

  test('shows profile', async ({ page }) => {
    await expect(page.getByText('Ada')).toBeVisible();
  });

  test('shows orders', async ({ page }) => {
    await expect(page.getByText('Orders')).toBeVisible();
  });
});
