import type { Locator, Page } from '@playwright/test';

/** Page object used by several tests: fixing the locator here fixes them all. */
export class CatalogPage {
  readonly buyButton: Locator;
  constructor(readonly page: Page) {
    this.buyButton = page.getByTestId('buy-btn'); // renamed to "purchase-btn" in the app
  }
  async open(): Promise<void> {
    await this.page.goto('/');
  }
  async buy(): Promise<void> {
    await this.buyButton.click();
  }
}
