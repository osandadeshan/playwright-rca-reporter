import { test } from '@playwright/test';
import { mockApp } from './support/app';
import { CatalogPage } from './pages/catalog.page';

test.describe('Catalog (page object)', () => {
  test('add to cart', async ({ page }) => {
    await mockApp(page);
    const catalog = new CatalogPage(page);
    await catalog.open();
    await catalog.buy();
  });

  test('add to cart twice', async ({ page }) => {
    await mockApp(page);
    const catalog = new CatalogPage(page);
    await catalog.open();
    await catalog.buy();
    await catalog.buy();
  });
});
