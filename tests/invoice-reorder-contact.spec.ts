import jsQR from 'jsqr';
import { expect, test } from './fixtures';

test('a paid invoice keeps its seller through checkout and the WhatsApp handoff', async ({ page }, testInfo) => {
  const seller = 'teajia-bali';
  const token = 'facefacefacefacefacefacefaceface';
  const tea = {
    id: 'invoice-tea', slug: 'receipt-oolong', type: 'Oolong', product_name: 'Receipt Oolong',
    stock_grams: 400, status: 'Active', retail_price_per_gram_usd: 0.2,
  };
  const orders: { store_slug: string; tracking_token: string }[] = [];
  await page.route('**/api/**', route => {
    const { pathname } = new URL(route.request().url());
    const reply = (json: unknown) => route.fulfill({ json });
    if (pathname === '/api/public/people/maker/pay-access') return reply({
      access: 'open', contributor: { id: 'maker', display_name: 'Invoice maker' },
      invoice: {
        invoice_number: 'BA-001', shop_slug: seller, shop_name: 'Receipt Seller',
        outstanding_usd: 0, paid: true, total_usd: 10, paid_usd: 10,
        lines: [{ product_id: tea.id, name: tea.product_name, type: tea.type, unit: 'g', quantity: 50, line_total_usd: 10 }],
      },
    });
    if (pathname.endsWith('/payment-methods')) return reply({ methods: [] });
    if (pathname === '/api/products/public/invoice-tea') return reply(tea);
    if (pathname === '/api/products/public' || pathname === '/api/s/teajia-bali/products') return reply([tea]);
    if (pathname === '/api/rates') return reply([{ currency: 'USD', rate_to_usd: 1 }, { currency: 'IDR', rate_to_usd: 16000 }]);
    if (pathname === '/api/network/stores') return reply({ stores: [] });
    if (pathname === '/api/s/teajia-bali' || pathname === '/api/s/other-shop') {
      const original = pathname.endsWith(seller);
      return reply({
        id: original ? 'a' : 'b', slug: original ? seller : 'other-shop', public_enabled: true,
        name: original ? 'Receipt Seller' : 'Other Shop', can_be_paid: true,
        whatsapp_number: original ? '6281234567890' : '6281111111111',
      });
    }
    if (pathname === '/api/inquiries' && route.request().method() === 'POST') {
      const order = route.request().postDataJSON();
      orders.push(order);
      return reply({ success: true, id: 'repeat', invoice_id: 'repeat-invoice', invoice_number: 'BA-002',
        tracking_token: order.tracking_token, ref_number: order.ref_number, source: order.source });
    }
    return reply([]);
  });
  await page.goto(`/people/maker/pay?account=other-shop&t=${token}`);
  await page.getByRole('button', { name: 'View Receipt Oolong' }).click();
  await page.getByTestId('link-tea-page').getByRole('button', { name: 'Add to order', exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.publicCart[0]?.storeSlug)).toBe(seller);
  await page.goto('/shop?store=other-shop');
  await page.locator('button[aria-label="Open shopping cart"]:visible, button[aria-label="Cart"]:visible, button[aria-label^="Cart,"]:visible').first().click();
  await page.getByLabel('Your name', { exact: true }).fill('Returning buyer');
  await page.getByLabel('City', { exact: true }).fill('Los Angeles');
  await page.getByLabel('State (two-letter code)', { exact: true }).fill('CA');
  await page.getByLabel('ZIP code', { exact: true }).fill('90012');
  await page.getByLabel('Street address and apartment', { exact: true }).fill('12 Test Lane');
  // An empty cart switches the active shop back to the one being browsed.
  const otherShop = page.waitForResponse(response => response.url().endsWith('/api/s/other-shop'));
  await page.getByRole('button', { name: 'Place order request', exact: true }).click();
  await otherShop;
  await expect(page.getByRole('region', { name: 'Order request confirmation' })).toContainText('saved with Receipt Seller');
  expect(orders).toHaveLength(1);
  expect(orders[0].store_slug).toBe(seller);
  const handoff = page.getByRole('link', { name: 'Discuss this order on WhatsApp' });
  await expect(handoff).toBeVisible();
  const url = new URL((await handoff.getAttribute('href'))!);
  expect(url.origin + url.pathname).toBe('https://wa.me/6281234567890');
  expect(url.searchParams.get('text')).toContain('/order/' + orders[0].tracking_token);
  expect(url.searchParams.get('text')).not.toContain(token);
  await page.screenshot({ path: testInfo.outputPath('seller-confirmation.png'), animations: 'disabled' });
  await page.getByText('Using a computer? Scan with your phone').click();
  const pixels = await page.getByLabel('Scan to open WhatsApp with this invoice link').evaluate(async svg => {
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 528;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image,0,0,528,528);
    return Array.from(ctx.getImageData(0,0,528,528).data);
  });
  const decoded = new URL(jsQR(new Uint8ClampedArray(pixels),528,528)!.data);
  expect(decoded.origin + decoded.pathname).toBe(url.origin + url.pathname);
  expect(decoded.searchParams.get('text')).toContain('/order/' + orders[0].tracking_token);
  expect(decoded.searchParams.get('text')).not.toContain(token);
});
