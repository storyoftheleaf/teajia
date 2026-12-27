import { expect, test, type Page, type Route } from './fixtures';
import { openYourTable } from './helpers/navigation';
import { baliPriceIdr } from '../src/lib/baliOrder';

// Keep postal checkout deterministic even when the machine running the tests is in Bali.
test.use({ timezoneId: 'America/Los_Angeles', locale: 'en-US' });

const CART_ITEM = {
  id: 'checkout-tea', name: 'Moonlight White', variant: '', category: 'tea',
  storeSlug: 'teajia-bali', storeName: 'Teajia Bali', quantityGrams: 50,
  packGrams: 25, packs: 2, lineKey: 'checkout-tea:25', pricePerGram: 0.15, totalPrice: 16,
};
const PRODUCT = {
  id: 'checkout-tea', type: 'White', product_name: 'Moonlight White', year: '2024',
  origin_country: 'China', origin_region: 'Fujian', retail_price_per_gram_usd: 0.15,
  stock_grams: 500, status: 'Active', description: 'Soft florals.',
};
async function fillUsAddress(page: Page) {
  await page.getByLabel('City', { exact: true }).fill('Los Angeles');
  await page.getByLabel('State', { exact: true }).fill('CA');
  await page.getByLabel('ZIP code', { exact: true }).fill('90012');
  await page.getByLabel('Street address and apartment', { exact: true }).fill('12 Test Lane');
}

type SubmittedRequest = {
  tracking_token: string; ref_number: string; source: string; customer_location: string;
  customer_contact: string; items_json: string; whatsapp_confirmation_consent?: boolean; update_email?: string;
  total_estimate_usd: number; currency: string; pickup?: boolean; us_shipping_postcode?: string;
  bali_method?: 'gosend' | 'pickup'; expected_subtotal_idr?: number; delivery_address?: string; store_slug?: string;
};
async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

async function prepare(page: Page, options: { canBePaid?: boolean; whatsapp?: boolean; failFirst?: boolean; changeRate?: boolean; allowPopup?: boolean; light?: boolean; emptyCart?: boolean; product?: Record<string, unknown>; canonicalPrice?: number; usShipping?: number; emptyCatalogue?: boolean; teaOnlyReady?: boolean } = {}) {
  const requests: SubmittedRequest[] = [];
  await page.addInitScript(({ item, allowPopup, light, emptyCart }) => {
    // Seed once per test context; a reload must exercise the app's saved state.
    if (!localStorage.getItem('checkout-fixture-seeded')) {
      localStorage.setItem('teajia-storage', JSON.stringify({ version: 5, state: { publicCart: emptyCart ? [] : [item], currency: 'USD', shopStoreSlug: 'teajia-bali' } }));
      localStorage.setItem('checkout-fixture-seeded', 'true');
    }
    if (light) localStorage.setItem('teajia_theme', 'light');
    (window as any).__checkoutPopupCalls = 0;
    const open = window.open.bind(window);
    window.open = (...args: Parameters<typeof window.open>) => { (window as any).__checkoutPopupCalls++; return allowPopup ? open(...args) : null; };
  }, { item: CART_ITEM, allowPopup: !!options.allowPopup, light: !!options.light, emptyCart: !!options.emptyCart });
  // The popup is real, but its destination never reaches WhatsApp or sends a message.
  await page.context().route('https://wa.me/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp handoff captured by local test.</p>' }));
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/inquiries' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as SubmittedRequest;
      requests.push(body);
      if (options.changeRate && body.expected_subtotal_idr !== 195000) return json(route,
        { code: 'bali_price_changed', error: 'The price changed. Review the new total before sending your request.' }, 409);
      if (options.failFirst && requests.length === 1) return json(route, { error: 'Could not save your request. Please retry.' }, 503);
      // This catalogue has a 100 g pack or two 25 g packs. The accepted exchange
      // rate differs from /api/rates so the confirmation must use the saved quote.
      const quantity = body.bali_method ? JSON.parse(body.items_json)[0].quantityGrams : 50;
      const savedPrice = options.canonicalPrice ?? (body.bali_method ? quantity === 100 ? 17 : 12 : undefined);
      const rate = 16210;
      return json(route, {
        success: true, id: 'request-1', invoice_id: 'invoice-1', invoice_number: 'TJB-0001',
        tracking_token: body.tracking_token, ref_number: body.ref_number, source: body.source, email_sent: false,
        shipping_quote_requested: body.us_shipping_postcode && options.usShipping == null ? true : undefined,
        checkout_payment_deadline: options.teaOnlyReady ? '2099-01-01T08:00:00Z' : undefined,
        bali: body.bali_method && savedPrice != null ? {
          method: body.bali_method, state: 'requested', rate, subtotal_idr: baliPriceIdr(savedPrice, rate),
          fare_idr: null, total_idr: null, paid_idr: 0, deadline: null, revision: 0,
        } : undefined,
        shipping_checkout: options.usShipping != null && body.us_shipping_postcode
          ? { packed_grams: null, shipping_usd: options.usShipping, payment_deadline: '2099-01-01T08:00:00Z' } : undefined,
        ...(savedPrice === undefined ? {} : {
          total_estimate_usd: savedPrice,
          invoice_items: [{ id: 'saved-line', product_id: CART_ITEM.id, name: CART_ITEM.name, quantity, quantity_unit: 'g', unit_price_usd: savedPrice / quantity, line_total_usd: savedPrice }],
        }),
      });
    }
    if (pathname === '/api/s/teajia-bali') return json(route, {
      id: 'bali-account', slug: 'teajia-bali', name: 'Teajia Bali', public_enabled: true,
      can_be_paid: options.canBePaid ?? true, whatsapp_number: options.whatsapp === false ? '' : '6281234567890', contact_email: 'shop@example.com',
    });
    if (pathname === '/api/products/public' || pathname === '/api/s/teajia-bali/products') return json(route, options.emptyCatalogue ? [] : [{ ...PRODUCT, ...options.product }]);
    if (pathname === '/api/rates') return json(route, [{ currency: 'USD', rate_to_usd: 1 }, { currency: 'IDR', rate_to_usd: options.changeRate && requests.length ? 16210 : 16000 }, { currency: 'Yuan', rate_to_usd: 7.1 }]);
    if (pathname.includes('/api/auth/')) return json(route, { error: 'Unauthorized' }, 401);
    if (pathname === '/api/network/stores') return json(route, { stores: [] });
    return json(route, []);
  });
  return requests;
}

async function openCart(page: Page) {
  await page.locator('button[aria-label="Open shopping cart"]:visible, button[aria-label="Cart"]:visible, button[aria-label^="Cart,"]:visible').first().click();
  await expect(page.getByRole('button', { name: 'Close cart', exact: true })).toBeVisible();
}

async function beginOrder(page: Page, chooseEmail = true) {
  await page.goto('/shop', { waitUntil: 'domcontentloaded' });
  await openCart(page);
  if (chooseEmail) await page.getByRole('radio', { name: 'Email', exact: true }).check();
  await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
  await page.getByLabel('Your email address', { exact: true }).fill('guest@example.com');
}

async function savedCart(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.publicCart);
}

function expectNoUsOrPriceFields(request: SubmittedRequest) {
  for (const field of ['us_shipping_postcode', 'delivery_city', 'delivery_state', 'delivery_country',
    'bali', 'rate', 'total_idr', 'fare_idr', 'subtotal_idr', 'bali_fare_idr', 'estimate_idr', 'estimateIdr']) {
    expect(request).not.toHaveProperty(field);
  }
}

async function checkCartWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const panel = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Close cart' }) });
  const overflow = await panel.evaluate(el => [document.documentElement, el, ...el.querySelectorAll('form, section, .tea-card-scroll, .btn-primary, [data-cart-line] button')]
    .map(node => node.scrollWidth - node.clientWidth));
  expect(Math.max(...overflow)).toBeLessThanOrEqual(1);
}

async function checkBaliSummary(page: Page, label: 'Subtotal' | 'Total') {
  const cart = page.getByRole('dialog', { name: 'Your order' });
  const total = cart.getByText(`${label} Rp192.000`, { exact: true });
  const due = cart.getByText('Due now Rp0', { exact: true });
  await page.evaluate(() => document.fonts.ready);
  await expect(total).toBeInViewport({ ratio: 1 });
  await expect(due).toBeInViewport({ ratio: 1 });
  expect((await total.boundingBox())?.y).toEqual((await due.boundingBox())?.y);
}

test.describe('Bali guest checkout', () => {
  test.use({ timezoneId: 'Asia/Makassar' });

  test('refreshes the rupiah amount for review if prices change before the request lands', async ({ page }) => {
    const requests = await prepare(page, { changeRate: true, whatsapp: false });
    await page.goto('/shop');
    await openCart(page);
    const cart = page.getByRole('dialog', { name: 'Your order' });
    await checkBaliSummary(page, 'Subtotal');
    await cart.getByRole('combobox', { name: 'Delivery area' }).selectOption({ label: 'Ubud' });
    await cart.getByLabel('Bali address or map pin').fill('Sample address, Ubud');
    await cart.getByLabel('Your name', { exact: true }).fill('Guest Customer');
    await cart.getByLabel('Your email address', { exact: true }).fill('guest@example.com');
    const quote = cart.getByRole('button', { name: 'Request a quote' });
    await quote.click();
    await expect(cart.getByRole('alert')).toContainText('The price changed.');
    await expect(cart.getByText('Subtotal Rp195.000', { exact: true })).toBeVisible();
    await expect(cart.getByLabel('GoSend estimate')).toHaveText('About Rp30.000');
    expect(requests.map(r => r.expected_subtotal_idr)).toEqual([192000]);
    await quote.click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toContainText('Rp195.000');
    expect(requests.map(r => r.expected_subtotal_idr)).toEqual([192000, 195000]);
    expect(requests[0].tracking_token).toBe(requests[1].tracking_token);
  });

  test('requests GoSend with a private map pin and retries after reload without automatic updates', async ({ page, isMobile }, testInfo) => {
    if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
    const requests = await prepare(page, { failFirst: true });
    await page.goto('/shop');
    await openCart(page);
    const cart = page.getByRole('dialog', { name: 'Your order' });
    await expect(cart.getByRole('radio', { name: 'GoSend in Bali' })).toBeChecked();
    await expect(cart.getByRole('combobox', { name: 'Currency', exact: true })).toHaveCount(0);
    await expect(cart.getByLabel('ZIP code')).toHaveCount(0);
    await checkBaliSummary(page, 'Subtotal');
    await expect(cart).not.toContainText(/PayPal|USD|\$/);
    await expect(cart.locator('[data-phone-country] select')).toHaveValue('ID');
    await checkCartWidth(page);
    const area = cart.getByRole('combobox', { name: 'Delivery area' });
    const estimate = cart.getByLabel('GoSend estimate');
    await expect(area).toHaveValue('');
    await expect(estimate).toBeEmpty();

    await cart.getByLabel('Your name', { exact: true }).fill('Guest Customer');
    await cart.getByLabel('Your WhatsApp number', { exact: true }).fill('08111234567');
    const consent = cart.getByRole('checkbox', { name: /Send me order and payment updates/ });
    await consent.uncheck();
    const quote = cart.getByRole('button', { name: 'Request a quote' });
    await quote.click();
    await expect(area).toBeFocused();
    await area.selectOption({ label: 'Canggu' });
    await expect(estimate).toHaveText('About Rp80.000');
    for (const name of ['Lovina', 'Amed', 'Other area']) {
      await area.selectOption({ label: name });
      await expect(estimate).toBeEmpty();
      await expect(cart).toContainText('check delivery to your address');
    }
    await area.selectOption({ label: 'Ubud' });
    await expect(estimate).toHaveText('About Rp30.000');
    await checkBaliSummary(page, 'Subtotal');
    await checkCartWidth(page);
    await page.screenshot({ path: testInfo.outputPath('bali-gosend.png'), animations: 'disabled' });
    await quote.click();
    const dropoff = cart.getByLabel('Bali address or map pin');
    await expect(dropoff).toBeFocused();
    expect(requests).toHaveLength(0);
    const pin = 'https://maps.example.test/ubud/private-pin-for-order?place=EntranceToTheGardenGate';
    await dropoff.fill(pin);
    await checkCartWidth(page);
    await quote.click();
    await expect(cart.getByRole('alert')).toContainText('Could not save');
    await expect(dropoff).toHaveValue(pin);
    expect(requests[0]).toMatchObject({
      store_slug: 'teajia-bali', source: 'website', currency: 'IDR', bali_method: 'gosend',
      customer_location: 'Ubud, Bali, Indonesia', delivery_address: pin, total_estimate_usd: 12,
      customer_contact: '+628111234567', whatsapp_confirmation_consent: false,
    });
    expectNoUsOrPriceFields(requests[0]);
    expect(requests[0]).not.toHaveProperty('pickup');
    expect(requests[0]).not.toHaveProperty('update_email');
    const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    expect(await storage()).not.toContain('private-pin-for-order');
    await page.reload();
    await openCart(page);
    await expect(dropoff).toHaveValue('');
    await expect(estimate).toHaveText('About Rp30.000');
    await expect(consent).not.toBeChecked();
    await dropoff.fill(pin);
    await quote.click();
    const receipt = page.getByRole('region', { name: 'Order request confirmation' });
    await expect(receipt).toContainText('Nothing is due now.');
    await expect(receipt).toContainText('check the route in Gojek');
    await expect(receipt).toContainText('Rp195.000');
    await expect(receipt).not.toContainText(/Rp192\.000|reserved|Pay by|PayPal|USD|\$|private-pin-for-order/);
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
    const path = `/order/${requests[0].tracking_token}`;
    await expect(receipt.getByRole('link', { name: /View order status/ })).toHaveAttribute('href', path);
    const handoff = page.getByRole('link', { name: 'Discuss this order on WhatsApp' });
    const message = new URL((await handoff.getAttribute('href'))!).searchParams.get('text');
    expect(message).toContain(path);
    expect(message).toContain(requests[0].ref_number);
    expect(message).not.toMatch(/private-pin-for-order|08111234567|Guest Customer/);
    expect(await storage()).not.toContain('private-pin-for-order');
    expect(await page.evaluate(() => (window as any).__checkoutPopupCalls)).toBe(0);
    expect(await savedCart(page)).toEqual([]);
    await checkCartWidth(page);
    await page.screenshot({ path: testInfo.outputPath('bali-gosend-receipt.png'), animations: 'disabled' });
    await page.getByRole('button', { name: 'Close cart' }).click();
    await openCart(page);
    await expect(page.getByRole('link', { name: new RegExp(requests[0].ref_number) })).toHaveAttribute('href', path);
  });
});

test('a paid guest can open the selling shop’s tea and return to the same private invoice', async ({ page }) => {
  await prepare(page, { emptyCart: true });
  const token = 'syntheticguesttrackingtoken0123456789';
  const receipt = `/order/${token}?invoice=invoice-two`;
  const line = { id: 'item', product_id: PRODUCT.id, name: PRODUCT.product_name, quantity: 50,
    quantity_unit: 'g', unit_price_usd: 0.15, line_total_usd: 7.5 };
  await page.route(`**/api/inquiries/${token}**`, route => json(route, {
    ref_number: 'TJ-RECEIPT', currency: 'USD', items_json: '[]', total_estimate_usd: 15,
    created_at: '2026-12-01', order: { status: 'Pending', payment_status: 'paid', invoice_id: 'invoice-two' },
    invoice_items: [
      { ...line, public_store_slug: 'shop-a' },
      { ...line, id: 'retired', name: 'Withdrawn tea', product_id: 'withdrawn', public_store_slug: null },
    ],
  }));
  const productReads: string[] = [];
  await page.route('**/api/s/shop-a/products/checkout-tea', route => {
    productReads.push(route.request().headers().referer ?? '');
    return json(route, { ...PRODUCT, product_name: 'Seller A Moonlight' });
  });

  await page.goto(receipt);
  const tea = page.getByRole('link', { name: PRODUCT.product_name });
  await expect(tea).toHaveAttribute('href', '/shop/product/checkout-tea?store=shop-a');
  await expect(page.getByText('Withdrawn tea', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Withdrawn tea' })).toHaveCount(0);
  await tea.click();
  await expect(page).toHaveURL(/\/shop\/product\/checkout-tea\?store=shop-a$/);
  await expect(page.getByText('Seller A Moonlight', { exact: true }).first()).toBeVisible();
  expect(productReads.length).toBeGreaterThan(0);
  expect(productReads.join()).not.toContain(token);
  await page.getByRole('button', { name: 'Back to receipt' }).click();
  await expect(page).toHaveURL(receipt);
  await expect(tea).toBeVisible();
});

test.describe('guest public checkout', () => {
  for (const failFirst of [false, true]) {
    test(`a pending checkout keeps focus and freezes undo until ${failFirst ? 'failure' : 'success'}`, async ({ page }) => {
      const requests = await prepare(page, { whatsapp: false, failFirst });
      await page.goto('/shop');
      await page.getByRole('button', { name: 'Choose amount for Moonlight White' }).click();
      await page.getByRole('dialog', { name: 'Moonlight White' }).getByRole('button', { name: /^100g/ }).click();
      await openCart(page);
      const lines = page.getByRole('article', { name: 'Moonlight White' });
      await expect(lines).toHaveCount(2);
      await lines.first().getByRole('button', { name: /Remove Moonlight White/ }).click();
      await page.getByRole('radio', { name: 'Pickup by arrangement in Bali' }).check();
      await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
      await page.getByLabel('Your email address', { exact: true }).fill('guest@example.com');
      const undo = page.getByRole('button', { name: 'Put it back' });
      await expect(undo).toBeEnabled();

      let release!: () => void;
      const wait = new Promise<void>(resolve => { release = resolve; });
      await page.route('**/api/inquiries', async route => { await wait; await route.fallback(); });
      const sent = page.waitForRequest(r => r.method() === 'POST' && new URL(r.url()).pathname === '/api/inquiries');
      const submit = page.getByRole('button', { name: 'Request pickup' });
      try {
        await submit.press('Enter');
        await sent;
        await expect(undo).toBeDisabled();
        await expect(page.getByRole('heading', { name: 'Your order', exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        const panel = page.getByRole('dialog', { name: 'Your order' });
        expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true);
        expect(await savedCart(page)).toMatchObject([{ packGrams: 100 }]);
      } finally {
        release();
      }

      if (failFirst) {
        await expect(page.getByRole('alert')).toContainText('Could not save');
        await expect(undo).toBeEnabled();
        await undo.press('Enter');
        await expect(lines).toHaveCount(2);
      } else {
        const receipt = page.getByRole('region', { name: 'Order request confirmation' });
        await expect(receipt).toContainText('100g');
        await expect(undo).toHaveCount(0);
        expect(await savedCart(page)).toEqual([]);
      }
      expect(requests).toHaveLength(1);
      expect(JSON.parse(requests[0].items_json)).toMatchObject([{ packGrams: 100 }]);
    });
  }

  for (const { failFirst, reopen } of [
    { failFirst: false, reopen: false }, { failFirst: true, reopen: false },
    { failFirst: false, reopen: true }, { failFirst: true, reopen: true },
  ]) {
    test(`a catalogue arriving during checkout preserves the ${failFirst ? 'retry' : 'receipt'}${reopen ? ' after closing and reopening' : ''}`, async ({ page }) => {
      if (reopen) await page.clock.install();
      const requests = await prepare(page, {
        whatsapp: false, failFirst, product: { retail_price_per_gram_usd: 0.25 }, canonicalPrice: 22,
      });
      let releaseCatalogue!: () => void;
      let releaseOrder!: () => void;
      const catalogue = new Promise<void>(resolve => { releaseCatalogue = resolve; });
      const order = new Promise<void>(resolve => { releaseOrder = resolve; });
      await page.route('**/api/products/public*', async route => { await catalogue; await route.fallback(); });
      await page.route('**/api/inquiries', async route => { await order; await route.fallback(); });
      const submit = page.getByRole('button', { name: 'Request pickup' });
      try {
        // Open a saved basket before today's prices are available.
        await page.goto('/shop', { waitUntil: 'domcontentloaded' });
        await openCart(page);
        await page.getByRole('radio', { name: 'Pickup by arrangement in Bali' }).check();
        await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
        await page.getByLabel('Your email address', { exact: true }).fill('guest@example.com');
        await expect(page.getByRole('combobox', { name: 'Currency', exact: true })).toHaveCount(0);
        const sent = page.waitForRequest('**/api/inquiries');
        await submit.press('Enter');
        await sent;
        if (reopen) {
          await page.getByRole('button', { name: 'Close cart' }).click();
          await expect(page.getByRole('dialog', { name: 'Your order' })).toHaveCount(0);
          // Return after the normal close animation and unmount have completed.
          await page.clock.fastForward(1000);
          await openCart(page);
        }
        await expect(page.getByRole('status').filter({ hasText: 'Saving request…' })).toBeVisible();
        await expect(submit).toHaveCount(0);
        const refreshed = page.waitForResponse('**/api/products/public*');
        releaseCatalogue();
        await (await refreshed).finished();
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        expect(await savedCart(page)).toMatchObject([{ totalPrice: 16 }]);
      } finally {
        releaseCatalogue();
        releaseOrder();
      }
      if (failFirst) {
        await expect(page.getByRole('alert')).toContainText('Could not save');
        await expect(page.getByText('The price changed since you added this.')).toBeVisible();
        await submit.click();
      }
      await expect(page.getByRole('region', { name: 'Order request confirmation' })).toContainText('Rp357.000');
      expect(await savedCart(page)).toEqual([]);
      expect(requests).toHaveLength(failFirst ? 2 : 1);
      expect(new Set(requests.map(request => request.tracking_token)).size).toBe(1);
    });
  }

  test('a changed weight keeps the next or previous keyboard stop and the last pack stays reachable', async ({ page }) => {
    await prepare(page);
    await page.goto('/shop');
    await openCart(page);
    const other = page.getByRole('button', { name: 'A different weight' });
    const weight = page.getByLabel('Grams per pack');
    const fewer = page.getByRole('button', { name: /One fewer pack/ });
    const more = page.getByRole('button', { name: /One more pack/ });
    await other.press('Enter');
    await weight.fill('75');
    await page.keyboard.press('Tab');
    await expect(fewer).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(fewer).toBeDisabled();
    await expect(more).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(weight).toBeFocused();
    await weight.fill('80');
    await page.keyboard.press('Shift+Tab');
    await expect(other).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(weight).toBeFocused();
    await weight.fill('100');
    await page.keyboard.press('Tab');
    await expect(more).toBeFocused();
    expect(await savedCart(page)).toMatchObject([{ packGrams: 100, quantityGrams: 100, packs: 1 }]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Close cart' })).toHaveCount(0);
  });

  test('keyboard focus follows a repacked tea through removal and undo', async ({ page }) => {
    await prepare(page);
    await page.goto('/shop');
    await openCart(page);
    const selected = page.getByRole('button', { name: /^50g pack/ });
    const other = page.getByRole('button', { name: 'A different weight' });
    await selected.press('Enter');
    await expect(selected).toBeFocused();
    await other.press('Enter');
    const weight = page.getByLabel('Grams per pack');
    await weight.fill('75');
    await page.keyboard.press('Enter');
    await expect(other).toBeFocused();
    await page.getByRole('button', { name: 'Remove Moonlight White from cart' }).press('Enter');
    const undo = page.getByRole('button', { name: 'Put it back' });
    await expect(undo).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(other).toBeFocused();
    await expect(weight).toHaveValue('75');
    expect(await savedCart(page)).toMatchObject([{ packGrams: 75, packs: 2, quantityGrams: 150 }]);
  });

  test('a failed checkout leaves the keyboard on the same request for retry', async ({ page }) => {
    const requests = await prepare(page, { failFirst: true, whatsapp: false });
    await beginOrder(page, false);
    await fillUsAddress(page);
    const submit = page.getByRole('button', { name: 'Place order request', exact: true });
    await submit.press('Enter');
    await expect(page.getByRole('alert')).toContainText('Could not save');
    await expect(submit).toBeFocused();
    expect(requests).toHaveLength(1);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Request received' })).toBeFocused();
    expect(requests).toHaveLength(2);
    expect(requests[1].tracking_token).toBe(requests[0].tracking_token);
    expect(requests[1].ref_number).toBe(requests[0].ref_number);
    expect(requests[1].items_json).toBe(requests[0].items_json);
    expect(await savedCart(page)).toEqual([]);
  });

  test('keyboard checkout stays in the order on first open, reverse Tab and reopen', async ({ page, isMobile }) => {
    const requests = await prepare(page);
    await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 640, height: 356 });
    await page.goto('/shop');
    const opener = page.getByRole('button', { name: 'Open shopping cart', exact: true });
    await opener.press('Enter');
    const close = page.getByRole('button', { name: 'Close cart', exact: true });
    const submit = page.getByRole('button', { name: 'Place order request' });
    await expect(close).toBeVisible();
    await expect(submit).toBeEnabled();
    await expect(close).toBeFocused();
    const dialog = page.getByRole('dialog', { name: 'Your order' });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await page.keyboard.press('Shift+Tab');
    await expect(submit).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('combobox', { name: 'Currency' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(close).toHaveCount(0);
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(close).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(opener).toBeFocused();
    expect(requests).toHaveLength(0);
    expect(await savedCart(page)).toEqual([expect.objectContaining({ packGrams: 25, packs: 2 })]);
  });

  test('Escape cancels a draft pack weight before it closes the cart', async ({ page }) => {
    const requests = await prepare(page);
    await page.goto('/shop');
    await openCart(page);
    await page.getByRole('button', { name: 'A different weight' }).press('Enter');
    const weight = page.getByLabel('Grams per pack');
    await weight.fill('75');
    await page.keyboard.press('Escape');
    await expect(weight).toHaveValue('25');
    await page.keyboard.press('Tab');
    expect(await savedCart(page)).toEqual([expect.objectContaining({ packGrams: 25, packs: 2 })]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Close cart' })).toHaveCount(0);
    expect(requests).toHaveLength(0);
  });

  test('the keyboard reaches the receipt after a request replaces the form', async ({ page, isMobile }) => {
    await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 1280, height: 800 });
    const requests = await prepare(page, { whatsapp: false });
    await beginOrder(page, false);
    await page.getByRole('radio', { name: 'Pickup by arrangement in Bali', exact: true }).check();
    await page.getByRole('button', { name: 'Request pickup' }).press('Enter');
    const receipt = page.getByRole('region', { name: 'Order request confirmation' });
    await expect(receipt).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Request received' })).toBeFocused();
    await page.keyboard.press('Tab');
    const statusLink = receipt.getByRole('link', { name: /View order status/ });
    await expect(statusLink).toBeFocused();
    await expect(statusLink).toContainText(requests[0].ref_number);
    await page.evaluate(() => document.fonts.ready);
    // The reference can move as a unit. Neither it nor the action should split.
    expect(await statusLink.evaluate(link => {
      const bounds = link.getBoundingClientRect();
      return [...link.children].map(part => {
        const range = document.createRange();
        range.selectNodeContents(part);
        const rows = [...range.getClientRects()].filter(r => r.width && r.height);
        return rows.length > 0 && rows.every(r => r.top < rows[0].bottom && r.bottom > rows[0].top
          && r.left >= bounds.left - 1 && r.right <= bounds.right + 1);
      });
    })).toEqual([true, true]);
    await page.keyboard.press('Escape');
    await expect(receipt).toHaveCount(0);
    expect(requests).toHaveLength(1);
  });

  test('chooses a catalogue amount before adding and submits the same pack and price', async ({ page }, testInfo) => {
    const requests = await prepare(page, { emptyCart: true });
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    const add = page.getByRole('button', { name: 'Choose amount for Moonlight White', exact: true });
    await expect(add).toBeVisible();
    expect(await savedCart(page)).toEqual([]);
    await add.click();
    const chooser = page.getByRole('dialog', { name: 'Moonlight White', exact: true });
    await expect(chooser).toBeVisible();
    expect(await savedCart(page)).toEqual([]);
    await expect(chooser.getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(chooser).toContainText('per gram');
    await chooser.getByRole('combobox', { name: 'Currency for every price on this page' }).selectOption('IDR');
    await expect(chooser.getByTestId('amount-total-100')).toHaveText('272k');
    expect(await chooser.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath('catalogue-quantity-picker.png'), animations: 'disabled' });
    await chooser.getByRole('button', { name: /^100g/ }).click();
    await expect(chooser).toHaveCount(0);
    await expect(page).toHaveURL(/\/shop$/);
    await expect.poll(() => savedCart(page)).toHaveLength(1);
    const [item] = await savedCart(page);
    expect(item).toMatchObject({ id: PRODUCT.id, packGrams: 100, packs: 1, quantityGrams: 100 });
    expect(item.totalPrice).toBe(17);
    await openCart(page);
    await expect(page.locator('.cart-toast')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'GoSend in Bali' })).toBeChecked();
    await expect(page.locator('#checkout-form')).toContainText('Rp272.000');
    await page.getByRole('radio', { name: 'US shipping quoted before payment' }).check();
    await expect(page.getByRole('combobox', { name: 'Currency', exact: true })).toHaveValue('IDR');
    await expect(page.locator('#checkout-form')).toContainText('Rp272k');
    await expect(page.getByRole('button', { name: 'Close cart', exact: true })).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.getByRole('button', { name: 'Close cart', exact: true }).evaluate(element => {
      let opacity = 1;
      for (let node: Element | null = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      return opacity;
    })).toBeGreaterThan(0.99);
    await page.screenshot({ path: testInfo.outputPath('catalogue-checkout-top-viewport.png'), animations: 'disabled' });
    await page.getByRole('radio', { name: 'Email', exact: true }).check();
    await page.getByLabel('Your name', { exact: true }).fill('Catalogue Customer');
    await page.getByLabel('Your email address', { exact: true }).fill('guest@example.com');
    await fillUsAddress(page);
    await page.getByLabel('Your email address', { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('catalogue-email-form-viewport.png'), animations: 'disabled' });
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(requests[0].source).toBe('website');
    expect(requests[0].currency).toBe('IDR');
    expect(requests[0].total_estimate_usd).toBe(item.totalPrice);
    expect(JSON.parse(requests[0].items_json)[0]).toMatchObject({ id: item.id, packGrams: item.packGrams, packs: 1, totalPrice: item.totalPrice });
    await expect.poll(() => savedCart(page)).toEqual([]);
  });

  test('an order priced in yuan saves, and names its money CNY', async ({ page }) => {
    const requests = await prepare(page);
    await beginOrder(page);
    await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('Yuan');
    await fillUsAddress(page);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(requests[0].currency).toBe('CNY');
  });

  test('orders US shipping on the website without opening WhatsApp or an email app', async ({ page }, testInfo) => {
    const requests = await prepare(page);
    await beginOrder(page);
    await expect(page.getByText('Subtotal · nothing due now')).toBeVisible();
    await expect(page.getByText(/Once we confirm shipping and accept your order/)).toContainText('24 hours');
    await expect(page.locator('#checkout-form')).not.toContainText(/tea first|charged separately/i);
    await fillUsAddress(page);
    await page.getByLabel('Street address and apartment', { exact: true }).fill('12 Test Lane');
    expect(await page.evaluate(() => localStorage.getItem('teajia_cartDetails'))).not.toContain('12 Test Lane');
    await page.locator('legend').filter({ hasText: /^Receiving$/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('checkout-form.png'), animations: 'disabled' });
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    const receipt = page.getByRole('region', { name: 'Order request confirmation' });
    await expect(receipt.getByText('Teajia Bali', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(receipt).toContainText('Once we accept your order, we’ll reserve it for 24 hours.');
    await expect(receipt).toContainText('Tea subtotal estimate');
    await expect(receipt).toContainText('Nothing is due now. You’ll pay once, including shipping.');
    await expect(receipt).not.toContainText(/Pay by|order is reserved|charged separately|Total with shipping/i);
    await expect(page.getByRole('link', { name: 'View order and pay' })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('checkout-receipt.png'), fullPage: true });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ source: 'website', customer_location: 'Los Angeles, CA 90012, United States', customer_contact: 'guest@example.com', delivery_address: '12 Test Lane' });
    expect(JSON.parse(requests[0].items_json)[0]).toMatchObject({ packGrams: 25, packs: 2 });
    expect(await page.evaluate(() => (window as any).__checkoutPopupCalls)).toBe(0);
    await expect(page.getByRole('link', { name: /View order status/ })).toHaveAttribute('href', `/order/${requests[0].tracking_token}`);
    await expect(page.getByText('Keep your private order-status link.', { exact: false })).toBeVisible();
    await expect(page.getByText('Order TJB-0001', { exact: true })).toBeVisible();
    await expect.poll(() => savedCart(page)).toEqual([]);
  });

  test('accepts a pickup request without making the customer invent a shipping location', async ({ page }, testInfo) => {
    const requests = await prepare(page, { whatsapp: false, light: true });
    await beginOrder(page, false);
    await expect(page.getByRole('group', { name: 'How we reply' })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Email', exact: true })).toHaveCount(0);
    await expect(page.getByText('No message app opens.', { exact: false })).toHaveCount(0);
    await expect(page.getByText('We’ll reply by email.', { exact: true })).toBeVisible();
    const email = page.getByRole('textbox', { name: 'Your email address', exact: true });
    await expect(email).toHaveAccessibleDescription('We’ll reply by email.');
    await expect(email).toHaveValue('guest@example.com');
    await page.getByRole('radio', { name: 'Pickup by arrangement in Bali', exact: true }).check();
    await expect(page.getByLabel('City', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Street address and apartment', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'WhatsApp', exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('checkout-light-form.png'), fullPage: true });
    await page.getByRole('button', { name: 'Request pickup', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests[0].customer_location).toBe('Pickup requested in Bali, Indonesia');
    expect(requests[0]).toMatchObject({
      source: 'website', customer_contact: 'guest@example.com', whatsapp_confirmation_consent: false,
      currency: 'IDR', bali_method: 'pickup',
    });
    expect(requests[0]).not.toHaveProperty('update_email');
  });

  test('switches from US shipping and GoSend to free Ubud pickup without sharing either address', async ({ page, isMobile }, testInfo) => {
    if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
    const requests = await prepare(page);
    await beginOrder(page);
    await fillUsAddress(page);
    await page.getByRole('radio', { name: 'GoSend in Bali' }).check();
    await page.getByRole('combobox', { name: 'Delivery area' }).selectOption({ label: 'Ubud' });
    await page.getByLabel('Bali address or map pin').fill('Bali test drop-off, Ubud');
    await page.getByRole('radio', { name: 'Pickup by arrangement in Bali', exact: true }).check();
    await expect(page.getByLabel('Bali address or map pin')).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Delivery area' })).toHaveCount(0);
    await expect(page.getByLabel('GoSend estimate')).toHaveCount(0);
    await expect(page.getByText(/Free pickup in Ubud/)).toBeVisible();
    await expect(page.getByText(/pay in cash when you collect/)).toBeVisible();
    await checkBaliSummary(page, 'Total');
    await expect(page.locator('#checkout-form')).toContainText('Rp192.000');
    await checkCartWidth(page);
    await page.screenshot({ path: testInfo.outputPath('bali-pickup.png'), animations: 'disabled' });
    await page.getByRole('button', { name: 'Request pickup' }).click();
    const receipt = page.getByRole('region', { name: 'Order request confirmation' });
    await expect(receipt).toContainText('Total · free pickup');
    await expect(receipt).toContainText('Rp195.000');
    await expect(receipt).toContainText('Nothing is due now.');
    await expect(receipt).toContainText('in Ubud');
    await expect(receipt).toContainText('pay cash at pickup');
    await expect(receipt).not.toContainText(/reserved|Pay by|PayPal|USD|\$/);
    await expect(page.getByRole('link', { name: 'View order status' }))
      .toHaveAttribute('href', `/order/${requests[0].tracking_token}`);
    expect(requests).toHaveLength(1);
    expect(requests[0]).not.toHaveProperty('pickup');
    expect(requests[0]).toMatchObject({ customer_location: 'Pickup requested in Bali, Indonesia', bali_method: 'pickup', currency: 'IDR', source: 'website' });
    expectNoUsOrPriceFields(requests[0]);
    expect(requests[0]).not.toHaveProperty('delivery_address');
    expect(JSON.stringify(requests[0])).not.toMatch(/Bali test drop-off|12 Test Lane|90012/);
    await checkCartWidth(page);
    await page.screenshot({ path: testInfo.outputPath('bali-pickup-receipt.png'), animations: 'disabled' });
  });

  test('preserves payment when a retry finds an older accepted tea-only reservation',async({page})=>{
    const requests=await prepare(page,{whatsapp:false,teaOnlyReady:true});await beginOrder(page,false);await fillUsAddress(page);
    await page.getByRole('button',{name:'Place order request',exact:true}).click();
    const receipt=page.getByRole('region',{name:'Order request confirmation'});
    await expect(receipt).toContainText('Your order is reserved.');
    await expect(receipt).toContainText('Tea subtotal');
    await expect(receipt.getByRole('status')).toContainText('Shipping is quoted and charged separately later.');
    await expect(receipt).toContainText(/Pay by .*Bali time/);
    await expect(receipt).not.toContainText('free pickup');
    await expect(receipt).not.toContainText('bank details');
    await expect(page.getByRole('link',{name:'View order and pay'})).toHaveAttribute('href',`/order/${requests[0].tracking_token}`);
  });

  test('an order retry without a current hold offers tracking without promising another reservation', async ({ page }) => {
    await prepare(page, { whatsapp: false });
    await page.route('**/api/inquiries', route => {
      const request = route.request().postDataJSON();
      return json(route, {
        success: true, idempotent: true, tracking_token: request.tracking_token, ref_number: request.ref_number,
        invoice_number: 'TJB-0001', total_estimate_usd: 16,
      });
    });
    await beginOrder(page, false);
    await fillUsAddress(page);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    const receipt = page.getByRole('region', { name: 'Order request confirmation' });
    await expect(receipt).toContainText('Open your private order page to check the current status and balance.');
    await expect(receipt).not.toContainText(/24 hours|draft invoice|reserved|pay by|nothing is due/i);
    await expect(page.getByRole('link', { name: /View order status/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View order and pay' })).toHaveCount(0);
  });

  test('a retry after acceptance shows the saved US shipping charge and total before bank transfer', async ({ page }) => {
    const requests = await prepare(page, { whatsapp: false, usShipping: 6, canonicalPrice: 16, failFirst: true });
    await beginOrder(page, false);
    await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('IDR');
    await page.getByRole('radio', { name: 'US shipping quoted before payment' }).check();
    await fillUsAddress(page);
    await page.getByLabel('ZIP code', { exact: true }).fill('90012');
    await page.getByLabel('Street address and apartment', { exact: true }).fill('12 Test Lane');
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Could not save your request');
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    const receipt = page.getByRole('region', { name: 'Order request confirmation' });
    await expect(receipt).toContainText('US shipping');
    await expect(receipt).toContainText('Rp96k');
    await expect(receipt).toContainText('Total with shipping');
    await expect(receipt).not.toContainText('charged separately');
    await expect(receipt).toContainText('Rp352k');
    await expect(page.getByRole('link', { name: 'View order and pay' })).toHaveAttribute('href', `/order/${requests[0].tracking_token}`);
    expect(requests[0]).toMatchObject({ us_shipping_postcode: '90012', delivery_address: '12 Test Lane' });
    expect(requests[1].tracking_token).toBe(requests[0].tracking_token);
  });

  for (const shipping of [0, 6.25]) {
    test(`a confirmed US delivery with $${shipping} shipping keeps its exact amount`, async ({ page }) => {
      await prepare(page, { whatsapp: false, usShipping: shipping, canonicalPrice: 16 });
      await beginOrder(page, false);
      await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('USD');
      await fillUsAddress(page);
      await page.getByRole('button', { name: 'Place order request', exact: true }).click();
      const receipt = page.getByRole('region', { name: 'Order request confirmation' });
      await expect(receipt.getByText('US shipping', { exact: true }).locator('..')).toContainText(`$${shipping}`);
      await expect(receipt.getByText('Total with shipping', { exact: true }).locator('..')).toContainText(`$${16 + shipping}`);
      await expect(receipt).not.toContainText(/nothing is due|free pickup|charged separately/i);
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true,
          value: { writeText: async (value: string) => { (window as any).copiedReceipt = value; } },
        });
      });
      await receipt.getByRole('button', { name: 'Copy order details and link' }).click();
      const copied = await page.evaluate(() => (window as any).copiedReceipt);
      expect(copied).toContain(`Shipping: $${shipping}\nInvoice total: $${16 + shipping}`);
      expect(copied).not.toContain('will be confirmed by message');
    });
  }

  test('catalogue and product page share the same quantity prices, and dismissal adds nothing', async ({ page }) => {
    await prepare(page, { emptyCart: true });
    await page.goto('/shop');
    const opener = page.getByRole('button', { name: 'Choose amount for Moonlight White', exact: true });
    await opener.click();
    const chooser = page.getByRole('dialog', { name: 'Moonlight White', exact: true });
    await expect(chooser.getByTestId('amount-total-100')).toBeVisible();
    const prices = await chooser.locator('[data-testid^="amount-total-"]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('data-testid'), node.textContent]));
    await page.keyboard.press('Escape');
    await expect(chooser).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(await savedCart(page)).toEqual([]);
    await page.getByRole('button', { name: 'View Moonlight White', exact: true }).click();
    await expect(page).toHaveURL(/\/shop\/product\//);
    // Wide layouts show the amounts in the order ledger without a toggle.
    if (page.viewportSize()!.width < 1200) {
      await page.getByRole('button', { name: /^Change amount, currently/ }).click();
    }
    const productList = page.getByRole('group', { name: 'Amount', exact: true });
    await expect(productList).toBeVisible();
    expect(await productList.locator('[data-testid^="amount-total-"]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('data-testid'), node.textContent]))).toEqual(prices);
  });

  test('the product order toast aligns with navigation above a full-width phone dock', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 850 });
    await prepare(page, { emptyCart: true });
    await page.goto('/shop');
    await page.getByRole('button', { name: 'View Moonlight White', exact: true }).click();
    const dock = page.locator('.commerce-dock');
    await dock.getByRole('button', { name: 'Add to order', exact: true }).click();
    await expect(page.locator('.cart-toast-band')).toBeVisible();

    for (const [width, inset] of [[320, 4], [359, 4], [360, 6], [374, 6], [375, 10], [390, 10]]) {
      await page.setViewportSize({ width, height: 850 });
      const edges = await page.locator('.bottom-nav-bar, .commerce-dock, .cart-toast-band').evaluateAll(elements =>
        elements.map(element => {
          const { left, right } = element.getBoundingClientRect();
          return [element.matches('.commerce-dock'), left, window.innerWidth - right];
        }),
      );
      expect(edges, `bottom surface insets at ${width}px`).toEqual([
        [true, 0, 0], [false, inset, inset], [false, inset, inset],
      ]);
    }
  });

  test('custom quantity is added only after confirmation', async ({ page }) => {
    await prepare(page, { emptyCart: true });
    await page.goto('/shop');
    await page.getByRole('button', { name: 'Choose amount for Moonlight White', exact: true }).click();
    await page.getByRole('button', { name: 'Custom amount, including sample sizes', exact: true }).click();
    const custom = page.getByRole('dialog', { name: 'Custom amount', exact: true });
    await custom.getByRole('spinbutton', { name: 'Amount in grams' }).fill('75');
    expect(await savedCart(page)).toEqual([]);
    await custom.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Moonlight White', exact: true })).toBeVisible();
    expect(await savedCart(page)).toEqual([]);
    await page.getByRole('button', { name: 'Custom amount, including sample sizes', exact: true }).click();
    await custom.getByRole('spinbutton', { name: 'Amount in grams' }).fill('999');
    await expect(custom.getByRole('button', { name: 'Add to cart', exact: true })).toBeDisabled();
    await custom.getByRole('spinbutton', { name: 'Amount in grams' }).fill('75');
    await custom.getByRole('button', { name: 'Add to cart', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await savedCart(page)).toMatchObject([{ packGrams: 75, packs: 1, quantityGrams: 75, totalPrice: 14 }]);
  });

  test('an incomplete or fractional pack edit leaves the saved order intact', async ({ page }) => {
    await prepare(page);
    await page.goto('/shop');
    await openCart(page);
    const sizes = page.getByRole('group', { name: /Pack size for Moonlight White/ });
    const other = sizes.getByRole('button', { name: 'A different weight' });
    await page.evaluate(() => document.fonts.ready);
    await expect(other).toHaveText('Other weight');
    expect(await other.evaluate(el => {
      const text = document.createRange();
      text.selectNodeContents(el);
      const rows = [...text.getClientRects()].filter(rect => rect.width && rect.height);
      return rows.every(rect => rect.top < rows[0].bottom && rect.bottom > rows[0].top);
    })).toBe(true);
    expect(await sizes.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return [...el.querySelectorAll('button')].every(button => {
        const rect = button.getBoundingClientRect();
        return button.scrollWidth <= button.clientWidth + 1 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      });
    })).toBe(true);
    await other.click();
    const grams = page.getByRole('spinbutton', { name: 'Grams per pack' });
    await expect(grams).toHaveValue('25');
    for (const draft of ['', '12.5', '10000']) {
      await grams.fill(draft);
      await grams.press('Tab');
      await expect(grams).toHaveValue('25');
      expect(await savedCart(page)).toMatchObject([{ packGrams: 25, packs: 2, quantityGrams: 50 }]);
    }
    await grams.fill('75');
    await grams.press('Enter');
    await expect.poll(() => savedCart(page)).toMatchObject([{ packGrams: 75, packs: 2, quantityGrams: 150 }]);
  });

  test('sealed tea offers whole units and normalizes a custom quantity before adding', async ({ page }) => {
    await prepare(page, { emptyCart: true, product: { sold_in_whole_units: 1, piece_weight_g: 100, form: 'Box', stock_grams: 350 } });
    await page.goto('/shop');
    await page.getByRole('button', { name: 'Choose amount for Moonlight White', exact: true }).click();
    const chooser = page.getByRole('dialog', { name: 'Moonlight White', exact: true });
    await chooser.getByRole('combobox', { name: 'Currency for every price on this page' }).selectOption('IDR');
    await expect(chooser.getByTestId('amount-total-25')).toHaveCount(0);
    const twoBoxes = chooser.getByRole('button', { name: /Two boxes/ });
    await expect(twoBoxes).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const option of [twoBoxes, chooser.getByRole('button', { name: /Three boxes/ })]) {
      expect(await option.evaluate(button => {
        const label = button.querySelector('span > span:first-child')!;
        const caption = label.nextElementSibling!;
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        const grams = caption.getBoundingClientRect();
        return grams.top >= text.bottom - 1 || grams.left >= text.right;
      })).toBe(true);
    }
    await expect(chooser.getByRole('button', { name: /Four boxes/ })).toHaveCount(0);
    await chooser.getByRole('button', { name: 'A larger number of units' }).click();
    const custom = page.getByRole('dialog', { name: 'Custom amount', exact: true });
    await custom.getByRole('spinbutton', { name: 'Amount in grams' }).fill('130');
    await expect(custom.getByRole('status')).toHaveText('200 g · Rp480k');
    expect(await savedCart(page)).toEqual([]);
    await custom.getByRole('button', { name: 'Add to cart', exact: true }).click();
    expect(await savedCart(page)).toMatchObject([{ packGrams: 200, packs: 1, quantityGrams: 200, totalPrice: 30 }]);
  });

  test('saves a request with a phone contact entirely on the website', async ({ page }) => {
    const requests = await prepare(page);
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openCart(page);
    await page.getByRole('radio', { name: 'WhatsApp', exact: true }).check();
    await fillUsAddress(page);
    await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
    // The customer's own number: the store's own (6281234567890) is refused as a customer contact.
    await page.getByLabel('Your WhatsApp number', { exact: true }).fill('+6281234567891');
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect.poll(() => requests).toHaveLength(1);
    expect(requests[0].source).toBe('website');
    expect(requests[0].customer_contact).toBe('+6281234567891');
    // WhatsApp updates are agreed by default (WHATSAPP_UPDATES_DEFAULT); no app is opened either way.
    expect(requests[0].whatsapp_confirmation_consent).toBe(true);
    await expect(page.getByRole('region', { name: 'Order request confirmation' }).getByText('Teajia Bali', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Order TJB-0001', { exact: true })).toBeVisible();
    await expect(page.getByText('Nothing is due now. You’ll pay once, including shipping.', { exact: true })).toBeVisible();
    await expect.poll(() => savedCart(page)).toEqual([]);
    expect(await page.evaluate(() => (window as any).__checkoutPopupCalls)).toBe(0);
  });

  test('requests an optional WhatsApp confirmation with explicit consent and no app handoff', async ({ page }, testInfo) => {
    const requests = await prepare(page);
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openCart(page);
    await fillUsAddress(page);
    await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
    await page.getByRole('radio', { name: 'WhatsApp', exact: true }).check();
    const contact = page.getByLabel('Your WhatsApp number', { exact: true });
    await contact.fill('+628111234567');
    const consent = page.getByRole('checkbox', { name: /Send me order and payment updates/ });
    // Agreed by default (Adrian, 2026-11-25); unticked, the updates can go to an email instead.
    await expect(consent).toBeChecked();
    await consent.uncheck();
    await expect(page.getByLabel('Email for order updates (optional)')).toBeVisible();
    await contact.fill('+628111234568');
    await consent.check();
    await expect(page.getByLabel('Email for order updates (optional)')).toHaveCount(0);
    await consent.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('whatsapp-consent.png'), animations: 'disabled' });
    expect(await page.locator('#checkout-form').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests[0]).toMatchObject({ customer_contact: '+628111234568', whatsapp_confirmation_consent: true, source: 'website' });
    expect(await page.evaluate(() => (window as any).__checkoutPopupCalls)).toBe(0);
  });

  test('a blocked popup does not block an order with a phone contact', async ({ page }) => {
    const requests = await prepare(page);
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openCart(page);
    await page.getByRole('radio', { name: 'WhatsApp', exact: true }).check();
    await fillUsAddress(page);
    await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
    await page.getByLabel('Your WhatsApp number', { exact: true }).fill('+6281234567891');
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(requests[0].source).toBe('website');
    expect(await page.evaluate(() => (window as any).__checkoutPopupCalls)).toBe(0);
  });

  test('delivery and reply choices fit their touch targets at 320 pixels', async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/shop');
    await openCart(page);
    const choices = page.locator('label:has(input[name=delivery]), label:has(input[name=reply-channel])');
    await expect(choices).toHaveCount(6);
    await page.evaluate(() => document.fonts.ready);
    const clipped = await choices.evaluateAll(labels => labels.flatMap(label => {
      const box = label.getBoundingClientRect();
      const minimum = parseFloat(getComputedStyle(label).getPropertyValue('--tap-min'));
      const parts = Array.from(label.querySelectorAll('span'), part => {
        const range = document.createRange();
        range.selectNodeContents(part);
        return range.getClientRects().length === 1 ? range.getBoundingClientRect() : null;
      });
      const fits = parts.length && parts.every((part, i) =>
        part && part.left >= box.left && part.right <= box.right &&
        part.top >= box.top && part.bottom <= box.bottom &&
        (i === 0 || parts[i - 1]!.right <= part.left));
      return fits && box.height >= minimum && box.left >= 0 && box.right <= innerWidth ? [] : [label.textContent];
    }));
    expect(clipped).toEqual([]);
    await page.getByRole('radio', { name: 'Somewhere else ask us first' }).check();
    await expect(page.getByLabel('Where are you?')).toBeVisible();
    await page.getByRole('radio', { name: 'Pickup by arrangement in Bali' }).check();
    await expect(page.getByRole('radio', { name: 'WhatsApp', exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Email', exact: true }).check();
    await expect(page.getByLabel('Your email address', { exact: true })).toBeVisible();
  });

  test('address validation never takes focus back from the next correction', async ({ page }) => {
    await prepare(page);
    await beginOrder(page);
    // Start the next correction as soon as the missing fields appear.
    const focus = await page.getByLabel('State', { exact: true }).evaluate(state => {
      const form = (state as HTMLInputElement).form!;
      return new Promise<string[]>(resolve => {
        const observer = new MutationObserver(() => {
          if (state.getAttribute('aria-invalid') !== 'true') return;
          observer.disconnect();
          const first = document.activeElement?.id;
          state.focus();
          requestAnimationFrame(() => requestAnimationFrame(() => resolve([first || '', document.activeElement?.id || ''])));
        });
        observer.observe(form, { subtree: true, attributes: true, attributeFilter: ['aria-invalid'] });
        form.requestSubmit();
      });
    });
    expect(focus).toEqual(['checkout-address', 'checkout-state']);
  });

  test('defaults to US shipping for a US guest and refuses an incomplete postal address', async ({ page }) => {
    const requests = await prepare(page);
    await beginOrder(page);
    await expect(page.getByRole('radio', { name: 'US shipping quoted before payment', exact: true })).toBeChecked();
    const state = page.getByLabel('State', { exact: true });
    const zip = page.getByLabel('ZIP code', { exact: true });
    await expect(state).toBeVisible();
    await expect(zip).toBeVisible();
    expect((await state.boundingBox())?.y).toEqual((await zip.boundingBox())?.y);
    await expect(page.getByRole('textbox', { name: 'Order note' })).toBeVisible();
    await expect(page.getByLabel('Country', { exact: true })).toHaveCount(0);
    await expect(page.locator('input[name=delivery]')).toHaveCount(4);
    await expect(page.getByRole('radio', { name: 'Pickup by arrangement in Bali' })).not.toBeChecked();
    await expect(page.getByRole('radio', { name: 'Somewhere else ask us first' })).not.toBeChecked();
    await expect(page.locator('input[name=reply-channel]')).toHaveCount(2);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    expect(requests).toHaveLength(0);
    await expect(page.getByText('Enter a valid US ZIP code.', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Street address and apartment', { exact: true })).toBeFocused();
    await fillUsAddress(page);
    await expect(state).toHaveValue('CA');
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests[0]).toMatchObject({ customer_location: 'Los Angeles, CA 90012, United States', delivery_country: 'US', delivery_city: 'Los Angeles', delivery_state: 'CA', us_shipping_postcode: '90012' });
  });

  test('keeps the basket after a failed save and reuses its private token after reload', async ({ page }) => {
    const requests = await prepare(page, { failFirst: true });
    await beginOrder(page);
    await fillUsAddress(page);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Could not save your request');
    expect(await savedCart(page)).toHaveLength(1);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await openCart(page);
    await page.getByRole('radio', { name: 'Email', exact: true }).check();
    await expect(page.getByLabel('Your email address', { exact: true })).toHaveValue('guest@example.com');
    await page.getByLabel('Street address and apartment', { exact: true }).fill('12 Test Lane');
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests).toHaveLength(2);
    expect(requests[1].tracking_token).toBe(requests[0].tracking_token);
    expect(requests[1].ref_number).toBe(requests[0].ref_number);
    await expect.poll(() => savedCart(page)).toEqual([]);
  });

  test('retains the receipt link after closing, reopening, and reloading an empty cart', async ({ page }) => {
    await page.clock.install();
    const requests = await prepare(page);
    await beginOrder(page);
    await fillUsAddress(page);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    // Reopen before the fade can unmount the old receipt.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
    await page.getByRole('button', { name: 'Continue browsing', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Close cart' })).toHaveCount(0);
    await openCart(page);
    await page.clock.resume();
    const recent = page.getByRole('region', { name: 'Recent requests' });
    await expect(recent.getByRole('link', { name: requests[0].ref_number })).toHaveAttribute('href', `/order/${requests[0].tracking_token}`);
    await expect(page.getByText('Your basket is empty.', { exact: true })).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await openCart(page);
    await expect(recent.getByRole('link', { name: requests[0].ref_number })).toHaveAttribute('href', `/order/${requests[0].tracking_token}`);
    expect(await savedCart(page)).toEqual([]);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia_recent_order_requests_v1')!));
    expect(Object.keys(stored[0]).sort()).toEqual(['createdAt', 'reference', 'storeSlug', 'trackingToken']);
    expect(requests).toHaveLength(1);
  });

  test('allows an order request before payment setup', async ({ page }) => {
    const requests = await prepare(page, { canBePaid: false });
    await beginOrder(page);
    await fillUsAddress(page);
    await page.getByRole('button', { name: 'Place order request', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(await savedCart(page)).toHaveLength(0);
  });
});

test('asks for a WhatsApp number before saving, then offers the connected WhatsApp chat', async ({ page }, testInfo) => {
  const requests = await prepare(page, { failFirst: true });
  await page.goto('/shop');
  await openCart(page);
  await expect(page.getByRole('radio', { name: 'WhatsApp', exact: true })).toBeChecked();
  await expect(page.getByLabel('Your WhatsApp number', { exact: true })).toHaveValue('');
  await page.getByLabel('Your name', { exact: true }).fill('Chat Customer');
  await fillUsAddress(page);
  await page.getByRole('button', { name: 'Place order request', exact: true }).click();
  await expect(page.locator('#checkout-contact-error')).toHaveText('Enter your WhatsApp number so we can reply, or choose Email above.');
  await expect(page.locator('#checkout-contact-error')).toBeInViewport();
  expect(requests).toHaveLength(0);
  expect(await savedCart(page)).toHaveLength(1);
  await page.getByLabel('Your WhatsApp number', { exact: true }).fill('+12015550123');
  await page.getByRole('button', { name: 'Place order request', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save');
  await expect(page.getByRole('link', { name: 'Discuss this order on WhatsApp', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Place order request', exact: true }).click();
  const handoff = page.getByRole('link', { name: 'Discuss this order on WhatsApp', exact: true });
  await expect(handoff).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({ customer_contact: '+12015550123', whatsapp_confirmation_consent: true });
  expect(requests[1].tracking_token).toBe(requests[0].tracking_token);
  const url = new URL((await handoff.getAttribute('href'))!);
  expect(url.origin + url.pathname).toBe('https://wa.me/6281234567890');
  const message = url.searchParams.get('text')!;
  expect(message).toContain('Moonlight White: 2 × 25g');
  expect(message).toContain('Los Angeles, CA 90012, United States');
  expect(message).toContain('Invoice: TJB-0001');
  expect(message).toContain(`/order/${requests[1].tracking_token}`);
  expect(message).not.toContain('/admin');
  expect(await page.evaluate(() => (window as any).__checkoutPopupCalls)).toBe(0);
  // Someone already on a phone has nothing to scan with.
  const scan = page.getByRole('button', { name: 'Scan with your phone' });
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    await expect(scan).toHaveCount(0);
  } else {
    await scan.click();
    const qr = page.getByRole('dialog', { name: 'Open WhatsApp' });
    await expect(qr).toBeVisible();
    await expect(page.getByRole('link', { name: 'Discuss this order on WhatsApp', exact: true })).toBeInViewport();
    await page.getByLabel('Scan to open WhatsApp with this invoice link').scrollIntoViewIfNeeded();
    await expect(page.getByLabel('Scan to open WhatsApp with this invoice link')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(qr).toHaveCount(0);
    await expect(scan).toBeVisible();
    await scan.click();
    await qr.getByRole('button', { name: 'Close' }).click();
    await expect(qr).toHaveCount(0);
  }
  await expect(page.getByRole('heading', { name: 'On WhatsApp', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('invoice-whatsapp-handoff.png'), fullPage: true });
  expect(await page.getByRole('region', { name: 'Order request confirmation' }).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect.poll(() => savedCart(page)).toEqual([]);
});

test('a US tracking link waits through a saved quote, then shows one balance and the acceptance deadline', async ({ page }, testInfo) => {
  await prepare(page, { emptyCart: true });
  const token = 'u'.repeat(43);
  const deadline = '2099-02-03T08:30:00Z';
  const detail = 'We’ll confirm shipping before accepting. Nothing is due yet.';
  let accepted = false;
  let quoted = false;
  let transfer = false;
  const providerReads: string[] = [];
  await page.route(`**/api/orders/${token}/paypal*`, route => {
    providerReads.push(route.request().url());
    return json(route, { enabled: !transfer && new URL(route.request().url()).pathname.endsWith('/paypal'), outstanding_usd: 17 });
  });
  await page.route(`**/api/inquiries/${token}`, route => json(route, {
    ref_number: 'TJ-US-ORDER', total_estimate_usd: 16, currency: 'USD', created_at: '2026-12-01',
    contact: { whatsapp: '+628111234567' },
    items_json: JSON.stringify([CART_ITEM]),
    invoice_items: [{ id: 'line', name: CART_ITEM.name, quantity_unit: 'g', quantity: 50, line_total_usd: 16 }],
    order: {
      invoice_id: 'test-invoice', invoice_number: 'TJB-0001', fulfillment_method: 'us_shipping',
      status: accepted ? 'Pending' : 'Draft', shipping_quote_status: quoted ? 'confirmed' : 'requested',
      quote_before_payment: !accepted, shipping_cost_usd: quoted ? 6 : null, order_payment_deadline: accepted ? deadline : null,
    },
    // A stale balance or payment configuration must never make a draft payable.
    payment: {
      has_methods: !accepted || transfer, pay_url: !accepted || transfer ? '/people/test/pay?amount=17' : null,
      total_usd: 22, credit_usd: 5, outstanding_usd: 17, paid_usd: 0, claims_pending: 0,
    },
    journey: accepted
      ? { stage: 'awaiting_payment', label: 'Awaiting payment', detail: 'Your total includes shipping.' }
      : { stage: 'received', label: 'Request received', detail },
  }));
  await page.goto(`/order/${token}`);
  const totals = page.locator('dl');
  const discussion = async () => new URL((await page.getByRole('link', { name: 'Discuss this order on WhatsApp' }).getAttribute('href'))!).searchParams.get('text');
  for (const quoteSaved of [false, true]) {
    if (quoteSaved) { quoted = true; await page.reload(); }
    await expect(page.getByTestId('order-journey-detail')).toHaveText(detail);
    await expect(page.getByTestId('order-journey-label')).toBeInViewport();
    const another = page.getByRole('textbox', { name: 'Look up another order' });
    await expect(another).toHaveValue('');
    await expect(another).toHaveAttribute('placeholder', 'Private code');
    await expect(page.getByText('Looking up a private tracking link')).toHaveCount(0);
    await expect(page.getByText('Estimated subtotal', { exact: true })).toBeVisible();
    await expect(page.getByText(/charged separately|Balance|Invoice total|Pay by|Reserved until/i)).toHaveCount(0);
    await expect(page.getByTestId('order-pay-link')).toHaveCount(0);
    await expect(page.getByTestId('order-payment-claim-open')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Pay with PayPal/ })).toHaveCount(0);
    expect(await discussion()).not.toContain('Invoice total');
    expect(providerReads).toHaveLength(0);
  }
  await page.screenshot({ path: testInfo.outputPath('us-awaiting-acceptance.png'), fullPage: true });
  accepted = true;
  await page.reload();
  await expect(page.getByTestId('order-journey-label')).toHaveText('Awaiting payment');
  for (const [label, amount] of [['Delivery', 6], ['Invoice total', 22], ['Tea credit', 5], ['Balance', 17]] as const) {
    await expect(totals.locator('div').filter({ hasText: label }).locator('dd')).toHaveText(`$${amount}.00`);
  }
  await expect(page.getByRole('button', { name: 'Pay with PayPal', exact: true })).toBeVisible();
  expect(await discussion()).toContain('Shipping: $6.00\nInvoice total: $22.00');
  await expect(page.getByTestId('order-pay-action').locator('time')).toHaveAttribute('datetime', deadline);
  await expect(page.getByText('Reserved until', { exact: false })).toBeVisible();
  transfer = true;
  await page.reload();
  await expect(page.getByTestId('order-pay-link')).toHaveAttribute('href', '/people/test/pay?amount=17');
  await expect(page.getByTestId('order-payment-claim-open')).toBeVisible();
  await expect(page.getByTestId('order-pay-action').locator('time')).toHaveAttribute('datetime', deadline);
  await expect(page.getByText('Pay by', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('us-accepted.png'), fullPage: true });
  const second = 'b'.repeat(43);
  await page.route(`**/api/inquiries/${second}`, route => json(route, {
    ref_number: 'TJ-SECOND', total_estimate_usd: 16, currency: 'USD', items_json: JSON.stringify([CART_ITEM]),
  }));
  await page.getByRole('textbox', { name: 'Look up another order' }).fill(second);
  await page.getByRole('button', { name: 'Look up', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Order TJ-SECOND' })).toBeVisible();
  const lookup = page.getByRole('textbox', { name: 'Look up another order' });
  await expect(lookup).toHaveValue('');
  await expect(page.getByTestId('order-pay-link')).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 705 });
  // Text in a placeholder can be cut off even when the input itself fits.
  const room = await lookup.evaluate(async (input: HTMLInputElement) => {
    await document.fonts.ready;
    const style = getComputedStyle(input);
    const context = document.createElement('canvas').getContext('2d')!;
    context.font = [style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    return input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      - context.measureText(input.placeholder).width;
  });
  expect(room).toBeGreaterThanOrEqual(0);
});

test('reopens the saved invoice conversation from its private status page after reload', async ({ page }) => {
  await prepare(page);
  const token = 'q'.repeat(43);
  await page.route(`**/api/inquiries/${token}`, route => json(route, {
    ref_number: 'TJ-20260928-1234ABCD', invoice_number: 'TJB-0001',
    order: { invoice_number: 'TJB-0001', status: 'Draft', shipping_destination: 'Ubud, Bali, Indonesia' },
    contact: { whatsapp: '+6281234567890' }, items_json: JSON.stringify([CART_ITEM]),
    total_estimate_usd: 16, currency: 'IDR', status: 'new', created_at: '2026-09-28T10:00:00Z',
  }));
  await page.goto(`/order/${token}`);
  const link = page.getByRole('link', { name: 'Discuss this order on WhatsApp', exact: true });
  await expect(link).toBeVisible();
  const first = await link.getAttribute('href');
  const message = new URL(first!).searchParams.get('text')!;
  expect(message).toContain('Invoice: TJB-0001');
  expect(message).toContain('Moonlight White: 2 × 25g');
  expect(message).toContain('Delivery: Ubud, Bali, Indonesia');
  expect(message).toContain(`/order/${token}`);
  await page.reload();
  await expect(link).toHaveAttribute('href', first!);
});

test('saved confirmation uses the server quote instead of a stale basket price', async ({ page }, testInfo) => {
  await prepare(page, { canonicalPrice: 23 });
  await beginOrder(page);
  await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('USD');
  await fillUsAddress(page);
  await page.getByRole('button', { name: 'Place order request', exact: true }).click();
  const confirmation = page.getByRole('region', { name: 'Order request confirmation' });
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toContainText('$23');
  await expect(confirmation).not.toContainText('$16');
  await page.screenshot({ path: testInfo.outputPath('canonical-confirmation.png'), animations: 'disabled' });
});

test('an empty real catalogue stays empty', async ({ page }) => {
  await prepare(page, { emptyCart: true, emptyCatalogue: true });
  await page.goto('/shop', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: /^Choose amount for/ })).toHaveCount(0);
  await expect(page.getByText('Moonlight White', { exact: true })).toHaveCount(0);
  // Empty data must not swap in the old demonstration shelf.
  await expect(page.getByText('Wild Tree Dian Hong', { exact: true })).toHaveCount(0);
});

for (const width of [320, 390]) {
  test.describe(`checkout reply retry at ${width}px`, () => {
    test.use({ viewport: { width, height: 820 } });

    test('pack prices and the request label fit inside their buttons', async ({ page }) => {
      await prepare(page);
      await page.goto('/shop', { waitUntil: 'domcontentloaded' });
      await openCart(page);
      const packs = page.getByRole('group', { name: /Pack size for/ }).getByRole('button');
      const place = page.getByRole('button', { name: 'Place order request', exact: true });
      await expect(place).toBeVisible();
      await expect(packs.first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const overflows = await place.or(packs).evaluateAll(buttons => buttons.flatMap(button => {
        const box = button.getBoundingClientRect();
        return Array.from(button.querySelectorAll('span')).filter(label => {
          const text = label.getBoundingClientRect();
          return text.left < box.left - 1 || text.right > box.right + 1;
        }).map(label => label.textContent);
      }));
      expect(overflows).toEqual([]);
      await expect(place).toBeInViewport({ ratio: 1 });
    });

    test('keeps an explicit WhatsApp opt-out and update email when retrying after reload', async ({ page, baseURL }) => {
      await page.context().route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
        ? route.continue() : route.abort());
      const requests = await prepare(page, { failFirst: true });
      await page.goto('/shop', { waitUntil: 'domcontentloaded' });
      await openCart(page);
      await page.getByLabel('Your name', { exact: true }).fill('Guest Customer');
      await fillUsAddress(page);
      await page.getByRole('radio', { name: 'WhatsApp', exact: true }).check();
      await page.getByLabel('Your WhatsApp number', { exact: true }).fill('+628111234567');
      const consent = page.getByRole('checkbox', { name: /Send me order and payment updates/ });
      const updates = page.getByLabel('Email for order updates (optional)', { exact: true });
      await consent.uncheck();
      await updates.fill('guest-updates@example.test');
      const place = page.getByRole('button', { name: 'Place order request', exact: true });
      await place.click();
      await expect(page.getByRole('alert')).toContainText('Could not save your request');
      expect(requests[0]).toMatchObject({ whatsapp_confirmation_consent: false, update_email: 'guest-updates@example.test' });

      await page.reload();
      await openCart(page);
      await expect(page.getByRole('radio', { name: 'WhatsApp', exact: true })).toBeChecked();
      await expect(consent).not.toBeChecked({ timeout: 2000 });
      await expect(updates).toHaveValue('guest-updates@example.test');
      await expect(page.getByLabel('Street address and apartment', { exact: true })).toHaveValue('');
      await fillUsAddress(page);
      await place.click();
      await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
      expect(requests).toHaveLength(2);
      expect(requests[1]).toMatchObject({
        ref_number: requests[0].ref_number,
        tracking_token: requests[0].tracking_token,
        whatsapp_confirmation_consent: false,
        update_email: 'guest-updates@example.test',
      });
      await expect.poll(() => page.evaluate(() =>
        Object.keys(sessionStorage).some(key => key.startsWith('teajia_pendingOrderRequest')))).toBe(false);
      expect(await page.evaluate(() => localStorage.getItem('teajia_cartDetails'))).not.toContain('guest-updates@example.test');
    });
  });
}

const buyerA = { id: 'cart-buyer-a', email: 'cart-first@example.test', name: 'First fixture buyer', role: 'user' };
const buyerB = { id: 'cart-buyer-b', email: 'cart-next@example.test', name: 'Next fixture buyer', role: 'user' };

const fixtureExpires = Math.floor(Date.now() / 1000) + 30 * 86_400;
function buyerToken(buyer: typeof buyerA) {
  return 'header.' + Buffer.from(JSON.stringify({ ...buyer, sub: buyer.id, exp: fixtureExpires })).toString('base64url') + '.fixture';
}

const replacementSeller = { id: 'second-seller', slug: 'second-seller', name: 'Fixture second seller', public_enabled: true };
const replacementTea = { ...PRODUCT, id: 'second-seller-tea', product_name: 'Second seller white' };

async function startSignedInCheckout(page: Page, baseURL: string, withSecondSeller = false) {
  await page.context().route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  const requests = await prepare(page);
  if (withSecondSeller) {
    await page.route('**/api/network/stores', route => json(route, [
      { id: 'bali-account', slug: 'teajia-bali', name: 'Teajia Bali' }, replacementSeller,
    ]));
    await page.route('**/api/s/second-seller', route => json(route, {
      ...replacementSeller, can_be_paid: true, contact_email: 'fixture-seller@example.test',
    }));
    await page.route('**/api/s/second-seller/products', route => json(route, [replacementTea]));
  }
  await page.addInitScript(token => {
    if (!sessionStorage.getItem('first-cart-sign-in-seeded')) {
      localStorage.setItem('teajia_token', token);
      sessionStorage.setItem('first-cart-sign-in-seeded', '1');
    }
  }, buyerToken(buyerA));
  await mockCartAuth(page);
  await beginOrder(page);
  await page.getByLabel('Your name', { exact: true }).fill('Previous private name');
  await page.getByLabel('Your email address', { exact: true }).fill('previous-private@example.test');
  await fillUsAddress(page);
  return requests;
}

async function mockCartAuth(page: Page) {
  await page.route('**/api/auth/**', route => {
    const request = route.request();
    if (new URL(request.url()).pathname === '/api/auth/login' && request.method() === 'POST') {
      return json(route, { token: buyerToken(buyerB) });
    }
    const next = request.headers().authorization === 'Bearer ' + buyerToken(buyerB);
    return json(route, next ? buyerB : buyerA);
  });
}

async function replaceBuyerInAnotherTab(page: Page) {
  const replacement = await page.context().newPage();
  // Both tabs share a catalogue cache. Signing in elsewhere must not seed it with an empty shop.
  await prepare(replacement);
  await mockCartAuth(replacement);
  await replacement.goto('/shop');
  await openYourTable(replacement);
  await replacement.getByRole('button', { name: 'Sign out', exact: true }).click();
  await replacement.getByRole('button', { name: 'Sign in', exact: true }).click();
  await replacement.getByLabel('Email or Username').fill(buyerB.email);
  await replacement.getByLabel('Password', { exact: true }).fill('replacement-fixture-password');
  await replacement.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(replacement).toHaveURL(/\/(account|shop)(?:[/?#]|$)/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token')))
    .toBe(buyerToken(buyerB));
  return replacement;
}

for (const width of [320, 390]) {
  test.describe(`checkout buyer and seller at ${width}px`, () => {
    test.use({ viewport: { width, height: 820 } });

    test('a replacement buyer cannot see the previous buyer’s local order link', async ({ page, baseURL }) => {
      const requests = await startSignedInCheckout(page, baseURL!);
      await page.getByRole('button', { name: 'Place order request', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Order request confirmation' })).toBeVisible();
      const reference = requests[0].ref_number;
      await replaceBuyerInAnotherTab(page);
      await page.reload();
      await openCart(page);
      await expect(page.getByText('Your basket is empty.', { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: reference })).toHaveCount(0);
      await page.getByRole('button', { name: 'Close cart', exact: true }).click();
      await page.getByRole('button', { name: 'Choose amount for Moonlight White', exact: true }).click();
      await page.getByRole('dialog', { name: 'Moonlight White', exact: true }).getByRole('button', { name: /^100g/ }).click();
      await openCart(page);
      await page.getByRole('radio', { name: 'Email', exact: true }).check();
      await expect(page.getByLabel('Your name', { exact: true })).toHaveValue(buyerB.name);
      await expect(page.getByLabel('Your email address', { exact: true })).toHaveValue(buyerB.email);
    });

    test('a late checkout reply cannot clear a replacement buyer’s new seller cart', async ({ page, baseURL }) => {
      await startSignedInCheckout(page, baseURL!, true);

      let submittedReference: string | undefined;
      let release!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      const oldReply = page.waitForResponse(response => new URL(response.url()).pathname === '/api/inquiries', { timeout: 25_000 });
      await page.route('**/api/inquiries', async route => {
        const old = route.request().postDataJSON() as SubmittedRequest;
        submittedReference = old.ref_number;
        await held;
        return json(route, { success: true, invoice_number: 'FIXTURE-PREVIOUS', tracking_token: old.tracking_token, ref_number: old.ref_number });
      });
      try {
        await page.getByRole('button', { name: 'Place order request', exact: true }).click();
        await expect.poll(() => submittedReference).toMatch(/^TJ-/);
        await replaceBuyerInAnotherTab(page);
        await expect(page.getByRole('button', { name: 'Close cart', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: /^Prices in / }).click();
        await page.getByRole('button', { name: /^Choose store, currently/ }).click();
        await page.getByText('Fixture second seller', { exact: true }).click();
        await page.getByRole('button', { name: 'Choose amount for Second seller white', exact: true }).click();
        await page.getByRole('dialog', { name: replacementTea.product_name, exact: true }).getByRole('button', { name: /^100g/ }).click();
        await expect.poll(() => savedCart(page)).toMatchObject([{ id: replacementTea.id, storeSlug: replacementSeller.slug }]);
      } finally {
        release();
      }
      expect((await oldReply).ok()).toBe(true);
      await expect.poll(() => page.evaluate(ref => Object.keys(localStorage).some(key =>
        key.startsWith('teajia_recent_order_requests_v1') && localStorage.getItem(key)?.includes(ref!)), submittedReference)).toBe(true);
      await openCart(page);
      await expect(page.getByRole('article', { name: replacementTea.product_name })).toBeVisible();
      await expect(page.getByText('FIXTURE-PREVIOUS', { exact: false })).toHaveCount(0);
    });

    test('checkout keeps the basket’s seller when browsing the next shop', async ({ page, baseURL }) => {
      const requests = await startSignedInCheckout(page, baseURL!, true);
      await page.getByRole('button', { name: 'Close cart', exact: true }).click();
      await page.getByRole('button', { name: /^Prices in / }).click();
      await page.getByRole('button', { name: /^Choose store, currently/ }).click();
      await page.getByText(replacementSeller.name, { exact: true }).click();
      await expect(page.getByRole('heading', { name: replacementTea.product_name })).toBeVisible();
      await openCart(page);
      await expect(page.getByRole('article', { name: CART_ITEM.name })).toBeVisible();
      await page.getByRole('radio', { name: 'Email', exact: true }).check();
      await page.getByLabel('Street address and apartment', { exact: true }).fill('12 Test Lane');
      await page.getByRole('button', { name: 'Place order request', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Order request confirmation' }).getByText('Teajia Bali', { exact: true })).toBeVisible();
      expect(requests[0]).toMatchObject({ store_slug: 'teajia-bali' });
    });
  });
}
