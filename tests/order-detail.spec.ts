import { test, expect, type Page } from './fixtures';

const member = { id: 'user-a', email: 'member@example.com', name: 'Member', role: 'member', active_account_id: 'acct-a', memberships: [] };
const token = [
  btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  btoa(JSON.stringify({ ...member, sub: member.id })),
  'signature',
].join('.');

const history = {
  orders: [{
    id: 'inv-a', invoice_number: 'A-001', status: 'Filled', total_amount_usd: 16,
    currency: 'USD', created_at: '2026-07-01T00:00:00.000Z', line_items_count: 2,
  }],
};

const detail = {
  id: 'inv-a', invoice_number: 'A-001', status: 'Filled', created_at: '2026-07-01T00:00:00.000Z',
  payment_date: '2026-07-02T00:00:00.000Z', fulfilled_at: '2026-07-03T00:00:00.000Z', currency: 'USD',
  items: [
    { id: 'line-1', product_id: 'product-1', name: 'Oolong', quantity: 2, unit_price_usd: 4, line_total_usd: 8 },
    { id: 'line-2', product_id: null, name: 'Tea tin', quantity: 1, unit_price_usd: 5, line_total_usd: 5 },
  ],
  subtotal_amount_usd: 13, shipping_amount_usd: 3, total_amount_usd: 16,
  contact: { whatsapp: '+62 812 3456 7890', email: 'orders@store.test' },
};

test.beforeEach(async ({ page }, testInfo) => {
  if (!testInfo.title.includes('unauthenticated')) {
    // Keep the synthetic member out of real authentication and background sync.
    // Order responses are installed per test below and take precedence.
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.route('**/api/auth/me', route => route.fulfill({ json: member }));
    await page.addInitScript(value => localStorage.setItem('teajia_token', value), token);
  }
});

async function mockHistory(page: Page) {
  await page.route('**/api/me/orders', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(history),
  }));
}

test('history row opens its order detail', async ({ page }) => {
  await mockHistory(page);
  await page.goto('/account/orders');
  await page.getByRole('button', { name: /A-001/ }).click();
  await expect(page).toHaveURL('/account/orders/inv-a');
});

test('detail shows loading then the complete inquiry journey above mobile navigation', async ({ page }) => {
  await page.route('**/api/me/orders/inv-a', async route => {
    await new Promise(resolve => setTimeout(resolve, 500));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) });
  });

  await page.goto('/account/orders/inv-a');
  await expect(page.getByLabel('Loading order details')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Order A-001' })).toBeVisible();
  await expect(page.getByText('Oolong', { exact: true })).toBeVisible();
  await expect(page.getByText('Tea tin', { exact: true })).toBeVisible();
  await expect(page.getByText('Jul 2, 2026')).toBeVisible();
  await expect(page.getByText('Jul 3, 2026')).toBeVisible();
  await expect(page.getByText('$16.00', { exact: true })).toBeVisible();
  const contact = page.getByRole('link', { name: 'Ask about this order on WhatsApp' });
  await expect(contact).toBeVisible();
  await expect(contact).toHaveAttribute('href', /^https:\/\/wa\.me\/6281234567890\?text=/);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // The fixed tab bar can cover a link Playwright considers in the viewport.
  // Scroll to the end of the order and verify a tap would land on the link.
  await page.keyboard.press('End');
  await contact.click({ trial: true });
  const clearance = await page.evaluate(() => {
    const action = document.querySelector('[data-testid="order-contact-action"]')?.getBoundingClientRect();
    const navElement = document.querySelector('[data-testid="bottom-tab-bar"]');
    const nav = navElement?.getBoundingClientRect();
    const navVisible = window.matchMedia('(max-width: 1023px)').matches
      && navElement && getComputedStyle(navElement).display !== 'none' && nav && nav.height > 0;
    return Boolean(action) && (!navVisible || action!.bottom <= nav!.top);
  });
  expect(clearance).toBe(true);
});

test('unauthenticated detail redirects with an encoded return path', async ({ page }) => {
  await page.goto('/account/orders/inv-a');
  await expect(page).toHaveURL(/\/signin\?returnTo=%2Faccount%2Forders%2Finv-a$/);
});

test('retryable detail error can recover', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/me/orders/inv-a', route => {
    attempts += 1;
    return route.fulfill({
      status: attempts === 1 ? 500 : 200,
      contentType: 'application/json',
      body: JSON.stringify(attempts === 1 ? { error: 'Order service unavailable' } : detail),
    });
  });
  await page.goto('/account/orders/inv-a');
  await expect(page.getByRole('alert')).toContainText('We could not load this order.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Order A-001' })).toBeVisible();
  expect(attempts).toBe(2);
});

test('missing order shows a Back action', async ({ page }) => {
  await page.route('**/api/me/orders/missing', route => route.fulfill({
    status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Order not found' }),
  }));
  await page.goto('/account/orders/missing');
  await expect(page.getByText('Order not found', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
});

test('zero shipping is displayed explicitly and email is the inquiry fallback', async ({ page }) => {
  await page.route('**/api/me/orders/inv-a', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ...detail, shipping_amount_usd: 0, total_amount_usd: 13, contact: { whatsapp: null, email: 'orders@store.test' } }),
  }));
  await page.goto('/account/orders/inv-a');
  await expect(page.getByTestId('shipping-total')).toContainText('$0.00');
  await expect(page.getByRole('link', { name: 'Ask about this order by email' })).toHaveAttribute('href', /mailto:orders@store\.test/);
});

test('a cancelled US request shows one status and no balance or future shipping charge', async ({ page }) => {
  const cancelled = {
    status: 'Void', quote_before_payment: true, payment: null, shipping_quote_status: 'requested',
    journey: { stage: 'closed', label: 'Order cancelled', detail: 'Nothing is due. Write to us if this was a mistake.' },
  };
  await page.route('**/api/me/orders', route => route.fulfill({ json: { orders: [{ ...history.orders[0], ...cancelled }] } }));
  await page.route('**/api/me/orders/inv-a', route => route.fulfill({ json: {
    ...detail, ...cancelled, payment_date: null, fulfilled_at: null, shipping_amount_usd: 0, total_amount_usd: 13,
  } }));
  await page.goto('/account/orders');
  const row = page.getByRole('button', { name: /A-001, Order cancelled/ });
  await expect(row).toBeVisible();
  await expect(row.getByText(/cancelled/i)).toHaveCount(1);
  await row.click();
  await expect(page.getByTestId('order-journey-label')).toHaveText('Order cancelled');
  await expect(page.getByTestId('order-journey-detail')).toContainText('Nothing is due');
  await expect(page.getByText(/cancelled/i)).toHaveCount(1);
  await expect(page.getByText(/charged separately|balance|awaiting payment/i)).toHaveCount(0);
  await expect(page.getByTestId('order-pay-link')).toHaveCount(0);
});

test('a US request in order history shows only an estimate until the shop accepts the quote', async ({ page }) => {
  let accepted = false;
  await page.route('**/api/me/orders', route => route.fulfill({ json: { orders: [{
    ...history.orders[0], status: 'Draft', invoice_number: 'TJB-000123', quote_before_payment: true,
    total_amount_usd: 13, journey: { stage: 'received', label: 'Request received' },
  }] } }));
  await page.route('**/api/me/orders/inv-a', route => route.fulfill({ json: {
    ...detail, status: accepted ? 'Pending' : 'Draft', shop_slug: 'teajia-bali', payment_date: null, fulfilled_at: null,
    shipping_quote_status: 'confirmed', quote_before_payment: !accepted,
    journey: accepted ? { stage: 'awaiting_payment', label: 'Awaiting payment' } :
      { stage: 'received', label: 'Request received', detail: 'Nothing is due until we accept your order.' },
    payment: { total_usd: 16, paid_usd: 0, credit_usd: 4, outstanding_usd: 12, has_methods: true,
      pay_url: '/people/test/pay?amount=12', payment_deadline: '2099-01-02T08:30:00Z' },
  } }));
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/account/orders');
  const request = page.getByRole('button', { name: 'TJB-000123, Request received, Estimate $13.00' });
  await expect(request.getByText('Estimate', { exact: true })).toBeVisible();
  expect(await request.evaluate(row => row.scrollWidth <= row.clientWidth && row.getBoundingClientRect().right <= innerWidth)).toBe(true);
  await request.click();
  if (viewport) await page.setViewportSize(viewport);
  const totals = page.getByRole('region', { name: 'Order totals' });
  await expect(totals).toContainText('Estimated subtotal');
  await expect(totals).toContainText('$13.00');
  await expect(totals).not.toContainText(/shipping|\$16|balance|credit/i);
  await expect(page.getByTestId('order-journey-detail')).toContainText('Nothing is due');
  await expect(page.getByTestId('order-pay-link')).toHaveCount(0);
  await expect(page.getByTestId('order-payment-claim-open')).toHaveCount(0);
  accepted = true;
  await page.reload();
  await expect(page.getByTestId('shipping-total')).toContainText('$3.00');
  await expect(totals).toContainText('Total$16.00');
  await expect(totals).toContainText('Tea credit$4.00');
  await expect(totals).toContainText('Balance$12.00');
  await expect(page.getByTestId('order-pay-link')).toHaveAttribute('href', '/people/test/pay?amount=12');
  await expect(page.getByTestId('order-payment-claim-open')).toBeVisible();
  await expect(page.getByText(/Pay by/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
