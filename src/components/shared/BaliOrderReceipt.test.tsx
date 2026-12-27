import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InventoryProvider } from '../../context/InventoryContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { api, type InvoicePayment } from '../../lib/api';
import type { BaliOrder } from '../../lib/baliOrder';
import type { BaliReceipt } from '../../lib/baliReceipt';
import OrderHistoryPage from '../../pages/OrderHistoryPage';
import { PayInvoiceTeas } from '../profile/PayInvoiceTeas';
import { BaliOrderReceipt } from './BaliOrderReceipt';

vi.mock('../../lib/api', async importOriginal => ({
  ...await importOriginal<typeof import('../../lib/api')>(), hasToken: () => true,
}));

const order: BaliOrder = {
  state: 'quoted', method: 'gosend', rate: 16_200, subtotal_idr: 203_000, fare_idr: 25_125,
  total_idr: 228_125, revision: 2, paid_idr: 0, deadline: '2099-10-02T12:00:00Z',
};
const payment: InvoicePayment = {
  recipient_name: 'Shop', recipient_slug: 'shop',
  pay_url: '/people/shop/pay?t=invoice-link&currency=IDR&amount=228125',
  has_methods: true, claims_pending: 0,
  total_usd: 14.08, paid_usd: 0, outstanding_usd: 14.08, credit_usd: 2,
};
const tracking = { token: 'private-tracking-token', failed: false, refresh: vi.fn() };
afterEach(() => { vi.unstubAllGlobals(); });
const render = (bali: Partial<BaliOrder> = {}, props: Partial<BaliReceipt> = {}, privateLink = true) =>
  renderToStaticMarkup(<BaliOrderReceipt order={{ bali: { ...order, ...bali }, payment, status: 'Pending', ...props }}
    tracking={privateLink ? tracking : undefined} />);

describe('buyer receipt for a Bali order', () => {
  it('sends only the chosen action and the reviewed revision, and rejects a stale choice', async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ success: true }))
      .mockResolvedValueOnce(Response.json({ error: 'Changed' }, { status: 409 }));
    vi.stubGlobal('fetch', send);
    await expect(api.inquiries.baliChoice(tracking.token, 'pickup', 2)).resolves.toEqual({ success: true });
    await expect(api.inquiries.baliChoice(tracking.token, 'retry', 2)).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls.map(([url, init]) => [
      new URL(String(url), 'https://teajia.com').pathname, init?.method, JSON.parse(String(init?.body)),
    ])).toEqual([
      ['/api/inquiries/private-tracking-token/bali', 'POST', { action: 'pickup', revision: 2 }],
      ['/api/inquiries/private-tracking-token/bali', 'POST', { action: 'retry', revision: 2 }],
    ]);
  });

  it('offers pickup while waiting, and a second route check only when GoSend was unavailable', () => {
    const waiting = render({ state: 'requested' }, { status: 'Draft' });
    expect(waiting).toContain('Choose pickup');
    expect(waiting).not.toContain('Try again later');
    const unavailable = render({ state: 'unavailable' }, { status: 'Draft' });
    expect(unavailable).toContain('GoSend is unavailable');
    expect(unavailable).toContain('Choose pickup');
    expect(unavailable).toContain('Try again later');
    const pickup = render({ state: 'requested', method: 'pickup', fare_idr: 0 }, { status: 'Draft' });
    expect(pickup).toContain('Ubud');
    expect(pickup).not.toContain('Choose pickup');
    const account = render({ state: 'unavailable' }, { status: 'Draft' }, false);
    expect(account).not.toContain('<button');
    for (const html of [waiting, unavailable, pickup, account]) {
      expect(html).toContain('Rp203.000');
      expect(html.replace(/<[^>]+>/g, '')).toContain('Due nowRp0');
      expect(html).not.toMatch(/Rp25\.125|Rp228\.125|invoice-link|USD|PayPal|Tea credit|\$/);
    }
  });

  it('preserves an exact, non-rounded fare and a genuine zero, and hands off only to the private payment page', () => {
    const html = render();
    expect(html).toContain('Rp25.125');
    expect(html).toContain('Rp228.125');
    expect(html).toContain('Confirm total');
    expect(html).toContain('/people/shop/pay?t=invoice-link');
    expect(html).not.toMatch(/private-tracking-token|USD|PayPal|Tea credit|\$/);
    const free = render({ method: 'pickup', fare_idr: 0, total_idr: 203_000 },
      { payment: { ...payment, pay_url: '/people/shop/pay?t=invoice-link' } });
    expect(free).toContain('Pickup in Ubud');
    expect(free).toContain('Rp0');
    expect(free).toContain('Pay cash at pickup');
    expect(free).toContain('Pay by transfer');
    expect(free).toContain('Reserved until');
    expect(free).not.toContain('Pay by <time');
  });

  it('keeps the cash pickup reservation usable without an IDR bank, and never asks for money twice', () => {
    const pickup: Partial<BaliOrder> = { method: 'pickup', fare_idr: 0, total_idr: 203_000 };
    for (const pay of [null, { ...payment, has_methods: false, pay_url: null }, payment]) {
      const view = render(pickup, { payment: pay });
      expect(view).toContain('Pay in cash when you collect');
      expect(view).toContain('Reserved until');
      expect(view).toContain('20:00 Bali time');
      expect(view).not.toMatch(/order-pay-link|invoice-link|Confirm total|Pay by transfer|arrange payment/);
    }
    for (const view of [
      render(pickup, { payment: { ...payment, claims_pending: 1 } }),
      render(pickup, { payment: { ...payment, bali: { ...order, ...pickup, revision: 1 } } }),
      render({ ...pickup, deadline: '2020-10-02T12:00:00Z' }),
      render({ ...pickup, state: 'paid', paid_idr: 203_000 }),
      render({ ...pickup, state: 'cancelled' }),
      render({ ...pickup, fare_idr: 5000 }),
      render(),
    ]) expect(view).not.toMatch(/cash|Reserved until/i);
  });

  it('shows the next step once money has been reported or received, without another invitation to pay', () => {
    const reported = render({}, { payment: { ...payment, claims_pending: 1 } });
    expect(reported).toContain('Payment reported');
    const paid = render({ state: 'paid', paid_idr: 228_125, deadline: '2020-10-02T12:00:00Z' });
    expect(paid).toContain('Paid in full');
    expect(paid).toContain('Rp228.125');
    const sent = render({ state: 'paid', paid_idr: 228_125 }, { journey: { stage: 'sent', label: 'Sent', at: null, detail: null } });
    expect(sent).toContain('Sent');
    for (const html of [reported, paid, sent]) expect(html).not.toMatch(/Confirm total|invoice-link|Quote expired/);
  });

  it('never offers a cancelled, unaccepted, expired, inconsistent or unprotected transfer', () => {
    const expired = render({ deadline: '2020-10-02T12:00:00Z' });
    expect(expired).toContain('Quote expired');
    expect(expired).not.toMatch(/Rp25\.125|Rp228\.125|Choose pickup|Try again later/);
    const noLink = render({}, { payment: null });
    expect(noLink).toContain('Contact the shop');
    for (const html of [
      expired, noLink, render({ state: 'cancelled' }), render({}, { status: 'Void' }),
      render({}, { status: 'Draft' }), render({ fare_idr: null }), render({ total_idr: 228_000 }),
      render({ deadline: null }), render({ rate: NaN }), render({ method: 'pickup' }),
      render({}, { payment: { ...payment, bali: { ...order, revision: order.revision - 1 } } }),
      render({}, { payment: { ...payment, pay_url: '/people/shop/pay?currency=IDR&amount=228125' } }),
      render({}, { payment: { ...payment, pay_url: '/people/shop/pay?t=invoice-link&currency=USD&amount=14.08' } }),
      render({}, { payment: { ...payment, pay_url: '/people/shop/pay?t=invoice-link&currency=IDR&amount=228000' } }),
    ]) expect(html).not.toMatch(/Confirm total|invoice-link/);
  });
});

describe('the saved quote across invoice and account pages', () => {
  it('keeps the invoice line, exact GoSend amount and total in rupiah even with unrelated USD totals', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    const client = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}><MemoryRouter><ThemeProvider><InventoryProvider>
        <PayInvoiceTeas bali={order} sellerSlug={null} sums={{ shipping_usd: 10, credit_usd: 3, total_usd: 22.5 }}
          lines={[{ name: 'Spring Oolong', product_id: 'spring', unit: 'g', quantity: 25, line_total_usd: 12.50,
            year: null, type: 'Oolong', chinese_name: null, origin_region: null, origin_country: null, image_url: null, form: null }]} />
      </InventoryProvider></ThemeProvider></MemoryRouter></QueryClientProvider>,
    );
    expect(html).toContain('Spring Oolong');
    expect(html.match(/Rp203\.000/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('Rp25.125');
    expect(html).toContain('Rp228.125');
    expect(html).not.toMatch(/Tea credit|Shipping|\$|USD/);
  });
  it('shows only the active quote in mixed order history and leaves legacy dollar orders alone', () => {
    const client = new QueryClient();
    const row = { invoice_number: 'B1', id: 'one', status: 'Pending', payment, currency: 'USD',
      created_at: '2026-01-08', line_items_count: 1, total_amount_usd: 14.08, journey: null };
    client.setQueryData(['me', 'orders'], { orders: [
      { ...row, bali: order },
      { ...row, invoice_number: 'B2', id: 'two', bali: { ...order, state: 'unavailable' }, status: 'Draft' },
      { ...row, invoice_number: 'US3', id: 'three', payment: null, total_amount_usd: 99 },
      { ...row, invoice_number: 'B4', id: 'four', payment: null,
        bali: { ...order, method: 'pickup', fare_idr: 0, total_idr: 203_000 } },
    ] });
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><MemoryRouter><OrderHistoryPage /></MemoryRouter></QueryClientProvider>);
    expect(html).toContain('Rp228.125');
    expect(html).toContain('GoSend is unavailable');
    expect(html).toContain('Rp203.000');
    expect(html).toContain('$99.00');
    expect(html.match(/Confirm total/g)).toHaveLength(1);
    expect(html.match(/Cash at pickup/g)).toHaveLength(1);
    expect(html.match(/Reserved until/g)).toHaveLength(1);
    expect(html).not.toMatch(/\$14\.08|sent payment/);
  });
});
