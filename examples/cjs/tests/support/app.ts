import type { Page } from '@playwright/test';

const SHOP = `<!doctype html><title>Shop</title>
<h1>Shop</h1>
<button data-testid="purchase-btn">Buy now</button>
<button disabled>Save</button>
<button>Item</button><button>Item</button>
<p id="total">Total: $45.00</p>
<ul><li class="row">a</li><li class="row">b</li><li class="row">c</li></ul>`;

const LOGIN = '<!doctype html><title>Login</title><h1>Please sign in</h1>';

/** Serves a tiny fake app on https://app.test without any real network access. */
export async function mockApp(page: Page): Promise<void> {
  await page.route('https://app.test/**', async (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname) {
      case '/':
        return route.fulfill({ contentType: 'text/html', body: SHOP });
      case '/login':
        return route.fulfill({ contentType: 'text/html', body: LOGIN });
      case '/dashboard':
        // Chromium does not follow a 302 produced by route.fulfill, so redirect client-side.
        return route.fulfill({
          contentType: 'text/html',
          body: "<script>location.replace('/login?redirect=%2Fdashboard')</script>",
        });
      case '/api/orders':
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: '{"error":"db down"}',
        });
      case '/api/profile':
        return route.fulfill({ contentType: 'application/json', body: '{"name":"Ada"}' });
      case '/slow':
        return; // never answered: simulates a hanging navigation
      default:
        return route.fulfill({ status: 404, body: 'not found' });
    }
  });
}
