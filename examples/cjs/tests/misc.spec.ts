import { expect, test } from '@playwright/test';
import { mockApp } from './support/app';

test('slow computation finishes', async () => {
  test.setTimeout(1500);
  await new Promise((resolve) => setTimeout(resolve, 6000)); // exceeds the test timeout
});

test('helper is used correctly', async () => {
  const helper = undefined as unknown as { run: () => void };
  helper.run(); // TypeError in test code
});

test('registers a new user', async () => {
  throw new Error('A user with this email already exists');
});

test('flaky: passes on retry', async ({ page }, testInfo) => {
  await mockApp(page);
  await page.goto('/');
  if (testInfo.retry === 0) await expect(page.getByTestId('nope')).toBeVisible();
});

test('something unexpected happens', async () => {
  throw new Error('The flux capacitor overheated');
});

test('passes: profile loads', async ({ page }) => {
  await mockApp(page);
  await page.goto('/');
  await expect(page.locator('.row')).toHaveCount(3);
});
