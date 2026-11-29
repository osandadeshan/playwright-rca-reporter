import { expect, test } from '@playwright/test';
import { mockApp } from './support/app';

test.describe('Network and environment', () => {
  test('orders API returns 200', async ({ page }) => {
    await mockApp(page);
    await page.goto('/');
    const status = await page.evaluate(async () => (await fetch('/api/orders')).status);
    expect(status).toBe(200); // backend returns 500
  });

  test('profile API is ok', async ({ page }) => {
    await mockApp(page);
    await page.goto('/');
    const status = await page.evaluate(async () => (await fetch('/api/profile')).status);
    expect(status).toBe(200);
  });

  test('slow page loads', async ({ page }) => {
    await mockApp(page);
    await page.goto('/slow'); // never answers -> navigation timeout
  });

  test('dashboard requires login', async ({ page }) => {
    await mockApp(page);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/); // redirected to /login
  });

  test('staging host resolves', async ({ page }) => {
    await page.route('https://staging.app.test/**', (route) => route.abort('namenotresolved'));
    await page.goto('https://staging.app.test/');
  });

  test('server is reachable', async ({ page }) => {
    await page.route('https://api.app.test/**', (route) => route.abort('connectionrefused'));
    await page.goto('https://api.app.test/health');
  });
});
