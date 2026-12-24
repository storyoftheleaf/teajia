import { expect, test, type Page } from './fixtures';

// Match the CSS viewport and pointer of desktop Chromium at 200% zoom.
test.use({
  viewport: { width: 640, height: 356 }, isMobile: false, hasTouch: false,
  deviceScaleFactor: 2, contextOptions: { reducedMotion: 'reduce' }, serviceWorkers: 'block',
});

// The test clock advances JS timers, while Chromium's animation timeline stays on wall time.
function finishToastMotion(page: Page) {
  return page.evaluate(() => {
    const toast = document.querySelector('.cart-toast');
    if (!toast) return null;
    for (const animation of toast.getAnimations()) animation.finish();
    return getComputedStyle(toast).opacity;
  });
}

test.beforeEach(async ({ page }) => {
  const tea = {
    id: 'checkout-tea', type: 'White', product_name: 'Moonlight White', year: '2024',
    origin_country: 'China', origin_region: 'Fujian', retail_price_per_gram_usd: 0.15,
    stock_grams: 500, status: 'Active',
  };
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/media/')) return route.fallback();
    if (path.startsWith('/api/auth/')) return route.fulfill({ status: 401, json: {} });
    if (path === '/api/products/public') return route.fulfill({ json: [tea] });
    if (path === '/api/rates') return route.fulfill({ json: [
      { currency: 'USD', rate_to_usd: 1 }, { currency: 'IDR', rate_to_usd: 16000 }, { currency: 'Yuan', rate_to_usd: 7.1 },
    ] });
    return route.fulfill({ json: path === '/api/network/stores' ? { stores: [] } : [] });
  });

  await page.clock.install();
  await page.goto('/shop');
  const choose = page.getByRole('button', { name: 'Choose amount for Moonlight White' });
  await choose.press('Enter');
  const amount = page.getByRole('dialog').getByRole('button', { name: /^100\s*g/ });
  await expect(amount).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Hold the five-second timeout still while the test follows real Tab presses.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 60_000));
  await amount.press('Enter');
  await expect(choose).toBeFocused();
  await page.clock.runFor(500);
  await expect.poll(() => finishToastMotion(page)).toBe('1');
  await expect(page.getByRole('button', { name: /Added Moonlight White, 100 g/ })).toBeVisible();
});

test('the order confirmation clears a covered footer link on the same Tab press', async ({ page }) => {
  // Settle the same scroll position before Tab so the native smooth scroll cannot race the check.
  const previous = page.getByRole('link', { name: 'Come to the tea table' });
  await previous.evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await previous.focus();
  const about = page.getByRole('link', { name: 'About', exact: true });
  expect(await about.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return !!document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('.cart-toast');
  })).toBe(true);

  for (const name of ['About', 'Instagram', 'Contact', 'Privacy']) {
    await page.keyboard.press('Tab');
    const link = page.getByRole('link', { name, exact: true });
    await expect(link).toBeFocused();
    expect(await link.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }), name).toBe(true);
  }
});

test('the confirmation waits for keyboard interaction and returns focus when dismissed', async ({ page }) => {
  const toast = page.locator('.cart-toast');
  await toast.getByRole('button', { name: /Open order/ }).focus();
  await page.keyboard.press('Tab');
  await page.clock.runFor(6000);
  expect(await finishToastMotion(page)).toBe('1');
  await expect(toast.getByRole('button', { name: 'Dismiss' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Choose amount for Moonlight White' })).toBeFocused();
});

test('opening the order by keyboard gives the panel a lasting return target', async ({ page }) => {
  await page.getByRole('button', { name: /Open order/ }).press('Enter');
  await page.clock.resume();
  await expect(page.getByRole('button', { name: 'Close cart' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Choose amount for Moonlight White' })).toBeFocused();
});

test('hover pauses the timeout and leaving the confirmation resumes it', async ({ page }) => {
  const toast = page.locator('.cart-toast');
  await toast.getByRole('button', { name: /Open order/ }).hover();
  await page.clock.runFor(6000);
  expect(await finishToastMotion(page)).toBe('1');
  await page.mouse.move(0, 0);
  await page.clock.runFor(6000);
  await page.clock.resume();
  await expect.poll(() => finishToastMotion(page)).toBeNull();
});
