import { expect, test } from './fixtures';

const teas = [
  { id: 'white', product_name: 'Moonlight White', retail_price_per_gram_usd: 0.15 },
  { id: 'shou', product_name: 'Grounded Shou', retail_price_per_gram_usd: 0.32 },
  { id: 'high', product_name: 'Mountain Reserve', retail_price_per_gram_usd: 12.50 },
  { id: 'sample', product_name: 'Little Spring', retail_price_per_gram_usd: 0.16, stock_grams: 25 },
].map(tea => ({
  type: 'White', year: '2024', origin_country: 'China', origin_region: 'Fujian',
  status: 'Active', stock_grams: 300, ...tea,
}));

for (const [currency, price] of Object.entries({ USD: '$18', Yuan: 'CN¥126', IDR: 'Rp288k' })) {
  test(`shop price frames keep the complete ${currency} amount beside the tea name`, async ({ page, isMobile }) => {
    const last_updated = new Date().toISOString();
    const rates = Object.entries({ USD: 1, Yuan: 7, IDR: 16000 }).map(([currency, rate_to_usd]) => ({
      currency, rate_to_usd, last_updated,
    }));
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path.startsWith('/api/media/')) return route.fallback();
      if (path.startsWith('/api/auth/')) return route.fulfill({ status: 401, json: {} });
      return route.fulfill({ json: path === '/api/products/public' ? teas : path === '/api/rates' ? rates :
        path === '/api/network/stores' ? { stores: [] } : [] });
    });
    await page.addInitScript(currency => localStorage.setItem('teajia-storage', JSON.stringify({
      version: 6, state: { currency, hasCurrencyPreference: true },
    })), currency);
    await page.goto('/shop');
    const controls = page.locator('.tea-ledger-shop .tea-weigh-price');
    await expect(controls).toHaveCount(teas.length);
    const shou = page.locator('[data-tea-ledger-row]').filter({ hasText: 'Grounded Shou' });
    const add = shou.locator('.tea-weigh-price');
    await expect(add).toContainText(price);
    await page.evaluate(() => document.fonts.ready);

    async function checkRows() {
      const rows = await controls.evaluateAll(buttons => buttons.map(button => {
        const frame = button.getBoundingClientRect();
        const title = button.closest('[data-tea-ledger-row]')!.querySelector('h3')!;
        const padding = parseFloat(getComputedStyle(button).paddingRight);
        const first = button.firstElementChild!.getBoundingClientRect();
        const last = button.lastElementChild!.getBoundingClientRect();
        return {
          label: button.textContent ?? '',
          right: frame.right,
          inset: Math.min(first.left - frame.left, frame.right - last.right),
          padding,
          titleFits: title.scrollWidth <= title.clientWidth + 1 && title.getBoundingClientRect().right < frame.left,
        };
      }));
      for (const row of rows) {
        expect(row.inset, row.label).toBeGreaterThanOrEqual(row.padding - 1);
        expect(row.right, row.label).toBeCloseTo(rows[0].right, 0);
        expect(row.titleFits, row.label).toBe(true);
      }
    }

    for (const width of isMobile ? [390, 360, 320] : [1280]) {
      await page.setViewportSize({ width, height: 780 });
      await checkRows();
    }
    await shou.getByRole('button', { name: 'Weigh more' }).click();
    await expect(add).not.toContainText(price);
    await checkRows();
    await add.click();
    await expect(add).toHaveText('Add more');
    await checkRows();

    const ordered = shou.getByTestId('tea-ledger-in-order');
    const confirmation = page.locator('.cart-toast-band');
    await expect(ordered).toHaveText('In your order · 100g');
    await expect(confirmation).toContainText('100 g');
    // Check what actually fits. The old labels included the grams in the DOM,
    // but both quantities fell after an ellipsis on a narrow screen.
    for (const label of [ordered, confirmation.getByText(/100 g/), confirmation.getByText('View order')]) {
      const fit = await label.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const box = range.getBoundingClientRect();
        // A middle dot and the weight can be separate text runs on the same line.
        const lines = Array.from(range.getClientRects()).filter(rect => rect.width);
        const parent = el.closest('p, .cart-toast-band button')!;
        const frame = parent.getBoundingClientRect();
        return {
          oneLine: lines.every(rect => Math.abs(rect.top - box.top) <= 1),
          inside: box.left >= frame.left && box.right <= frame.right,
          unclipped: !el.closest('.truncate') && parent.scrollWidth <= parent.clientWidth + 1,
        };
      });
      expect(fit).toEqual({ oneLine: true, inside: true, unclipped: true });
    }
    await confirmation.getByRole('button', { name: 'Dismiss' }).click();
    await expect(confirmation).toHaveCount(0);
    await add.click();
    await expect(ordered).toHaveText('In your order · 200g');
    await expect(confirmation).toContainText('100 g');
  });
}
