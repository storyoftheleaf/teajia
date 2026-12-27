import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BaliOrder } from '../../lib/baliOrder';
import type { InvoicePayment, InvoicePaymentRecord } from '../types';
import { BaliOrderPanel } from './BaliOrderPanel';
import { baliLineName, baliQuote, baliRefund, baliReply, baliTransfer, canCancelBali, goSendTracking } from './baliSale';
import { canAddToInvoice } from './OpenInvoiceSheet';
import { canShip, canShipNoChargeOrder, orderPlace, orderWords, quoteAcceptance, salesTotal, type OrderFacts } from './orderRows';

const requested: BaliOrder = {
  method: 'gosend', state: 'requested', revision: 4, rate: 16_000,
  subtotal_idr: 203_000, total_idr: null, fare_idr: null, paid_idr: 0, deadline: null,
};
const quoted: BaliOrder = {
  ...requested, state: 'quoted', revision: 5, fare_idr: 40_000, total_idr: 243_000,
  deadline: '2099-01-01T09:00:00Z',
};
const expired: BaliOrder = { ...quoted, state: 'expired', deadline: '2020-01-01T09:00:00Z' };
const paid: BaliOrder = { ...quoted, state: 'paid', paid_idr: 243_000 };
const payment: InvoicePayment = {
  has_methods: true, pay_url: 'https://teajia.com/people/example/pay?t=private-test&currency=IDR&amount=243000',
  recipient_name: 'Example', recipient_slug: 'example', claims_pending: 0,
  total_usd: 15.15, paid_usd: 0, outstanding_usd: 15.15,
};
const report: InvoicePaymentRecord = {
  id: 'claim', invoice_id: 'local-invoice', status: 'claimed', claimed_by: 'customer', currency: 'IDR',
  claimed_at: '2019-12-31T22:00:00Z', created_at: '2019-12-31T22:00:00Z', amount_usd: 15.15, amount_original: 243_000,
};

function sale(bali: BaliOrder, over: Partial<OrderFacts> = {}) {
  const draft = bali.state === 'requested' || bali.state === 'unavailable';
  const received = bali.state === 'paid';
  return {
    id: 'local-invoice', invoice_number: 'TEST-2', customer_name: 'Example Buyer', customer_phone: '+620000',
    delivery_address: 'Jl. Example\nhttps://maps.example.test/longpin', display_currency: 'USD',
    status: draft ? 'Draft' : 'Pending', created_at: '2026-12-11T08:00:00Z',
    payment_status: received ? 'paid' : 'unpaid', inventory_deducted: received,
    computed_total: 12.65, shipping_cost_usd: 2.50, payment: received ? { ...payment, outstanding_usd: 0 } : payment,
    ...over, bali,
  } satisfies OrderFacts;
}

function panel(order: ReturnType<typeof sale>, reports?: InvoicePaymentRecord[]) {
  const client = new QueryClient({ defaultOptions: { queries: { initialData: reports } } });
  const html = renderToStaticMarkup(<QueryClientProvider client={client}>
    <BaliOrderPanel order={order} onChanged={async () => {}} handoff={canShip(order) ? 'Handoff' : null} />
  </QueryClientProvider>);
  client.clear();
  return html;
}

describe('GoSend from Ubud', () => {
  it('shows one weight while preserving different pack sizes and teaware names', () => {
    expect(baliLineName('Old tree white, test (50 g)', 50, 'g')).toBe('Old tree white, test');
    expect(baliLineName('Old tree white 50g', 50)).toBe('Old tree white');
    expect(baliLineName('Old tree white (50 g)', 100)).toBe('Old tree white (50 g)');
    expect(baliLineName('Tea (2 × 25 g)', 50)).toBe('Tea (2 × 25 g)');
    expect(baliLineName('Tin (50 g)', 50, 'unit')).toBe('Tin (50 g)');
  });

  it('keeps an optional reference on GoSend only and renders it as plain text after handoff', () => {
    const tracking_number = 'https://example.test/one-trip';
    const order = sale(paid, { tracking_number });
    expect(goSendTracking(order, '  trip-12  ')).toBe('trip-12');
    expect(goSendTracking(order, '  ')).toBeUndefined();
    expect(goSendTracking(sale({ ...paid, method: 'pickup' }), 'trip-12')).toBeUndefined();
    expect(panel(order)).not.toContain(tracking_number);
    const html = panel({ ...order, status: 'Filled' });
    expect(html).toContain(tracking_number);
    expect(html).toContain('Copy tracking reference');
    expect(html).not.toMatch(/href=|Handoff/);
  });

  it('accepts one reviewed fare in rupiah without rounding it or using an exchange rate', () => {
    for (const input of ['40037', 'Rp40.037', '40.037', ' Rp 40.037 ']) {
      expect(baliQuote(requested, input)).toEqual({
        bali_action: 'quote', expected_shipping_quote_revision: 4, bali_fare_idr: 40_037, expected_total_idr: 243_037,
      });
    }
    expect(baliQuote(requested, '0')?.expected_total_idr).toBe(203_000);
    expect(baliQuote({ ...requested, method: 'pickup' }, '40000')).toMatchObject({ bali_fare_idr: 0, expected_total_idr: 203_000 });
    expect(baliQuote(quoted, '100')).toBeNull();
  });

  it('leaves the fare unconfirmed for a blank, fraction, ambiguous input or invalid revision', () => {
    for (const input of ['', '  ', '-1', '+200', '1e5', '12.5', '40,000', '1.00', '0.100', '1000000000']) {
      expect(baliQuote(requested, input)).toBeNull();
    }
    expect(baliQuote({ ...requested, revision: -1 }, '0')).toBeNull();
    expect(baliQuote({ ...requested, subtotal_idr: Number.MAX_SAFE_INTEGER }, '1')).toBeNull();
  });

  it('offers the area estimate once without filling the fare or accepting a new or retried order', () => {
    for (const revision of [0, 6]) {
      const order = sale({ ...requested, revision }, { shipping_destination: 'Canggu, Bali, Indonesia' });
      const html = panel(order);
      expect(html).toContain('GoSend · Canggu');
      expect(html).toContain('Check from Mario Antiques in Gojek. Book after payment.');
      expect(html).toContain('Area estimate');
      expect(html).toMatch(/<button[^>]*type="button"[^>]*><span>Use Rp80\.000<\/span>/);
      expect(html.match(/Rp80\.000/g)).toHaveLength(1);
      expect(html).toMatch(/<input[^>]*value=""/);
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*><span>Confirm fare &amp; accept/);
      expect(html).toContain(order.delivery_address);
      expect(html).toContain('Copy address or pin');
      expect(html).not.toMatch(/Rp283\.000|href=|Record transfer|Copy reply|Handoff/);
    }
  });

  it.each(['Amed', 'Lovina', 'Other area'])('asks staff to check %s without inventing a fare', name => {
    const html = panel(sale(requested, { shipping_destination: `${name}, Bali, Indonesia` }));
    expect(html).toContain(`GoSend · ${name}`);
    expect(html).toContain('Check availability from Mario Antiques in Gojek');
    expect(html).toContain('GoSend fare (IDR)');
    expect(html).not.toMatch(/Area estimate|Use Rp|Rp0/);
  });

  it('shows only the saved fare after acceptance and keeps suggestions off inactive trips and pickup', () => {
    const destination = { shipping_destination: 'Canggu, Bali, Indonesia' };
    for (const state of [quoted, paid]) {
      const html = panel(sale(state, destination));
      expect(html).toContain('Rp40.000');
      expect(html).toContain('Rp243.000');
      expect(html).not.toMatch(/Rp80\.000|Area estimate|GoSend fare \(IDR\)/);
    }
    expect(panel(sale({ ...requested, method: 'pickup' }, destination))).not.toMatch(/Canggu|Mario Antiques|Use Rp/);
    for (const state of [expired, { ...requested, state: 'unavailable' as const }]) {
      expect(panel(sale(state, destination))).not.toMatch(/Area estimate|Use Rp/);
    }
  });

  it('offers a manual fare and plain-text destination without a payment or booking link', () => {
    const html = panel(sale(requested, { shipping_destination: 'GoSend from Ubud, Bali', delivery_address: 'Canggu, Bali, Indonesia' }));
    expect(html).not.toMatch(/Area estimate|Use Rp/);
    expect(html).toContain('GoSend from Ubud');
    expect(html).toContain('Copy address or pin');
    expect(html).toContain('Copy phone');
    expect(html).toContain('Copy details');
    expect(html).toContain('GoSend unavailable');
    expect(html).toContain('Confirm fare &amp; accept');
    expect(html).toContain('Rp203.000');
    expect(html).not.toMatch(/href=|USD|\$|Record transfer|Mark paid|Copy reply|Handoff/);
  });

  it('keeps one copy action when the pin is the only detail', () => {
    const html = panel(sale(requested, { customer_name: '', customer_phone: '' }));
    expect(html).toContain('Copy address or pin');
    expect(html).not.toMatch(/Copy details|Copy phone/);
  });

  it('lets the shop offer another trip or free pickup without sending a payment request', () => {
    const unavailable = sale({ ...requested, state: 'unavailable' });
    const html = panel(unavailable);
    expect(html).toContain('Switch to pickup');
    expect(html).toContain('Check GoSend again');
    expect(html).toContain('Copy reply');
    expect(html).not.toMatch(/GoSend fare \(IDR\)|Record transfer|Handoff/);
    const reply = baliReply(unavailable, 'https://example.test/private');
    expect(reply).toContain('free pickup in Ubud');
    expect(reply).not.toMatch(/private|Rp|https/);
    const pickup = panel(sale({ ...requested, method: 'pickup' }));
    expect(pickup).toContain('Accept pickup');
    expect(pickup).toContain('Rp0');
    expect(pickup).not.toMatch(/GoSend|maps.example|Copy address/);
  });
});

describe('a single bank transfer per accepted order', () => {
  it('shares the approved amount on the protected link only while it can be paid', () => {
    const order = sale(quoted);
    const link = 'https://teajia.com/i/example';
    const reply = baliReply(order, link);
    expect(reply).toContain(link);
    expect(reply).toContain('Rp40.000');
    expect(reply).toContain('Rp243.000');
    expect(panel(order)).toContain('Copy reply');
    for (const other of [
      sale(quoted, { payment: null }), sale(quoted, { payment: { ...payment, pay_url: null } }),
      sale(quoted, { payment: { ...payment, pay_url: 'https://teajia.com/people/example/pay?currency=USD&amount=15.15&t=x' } }),
      sale(expired), sale(paid), sale(quoted, { status: 'Void' }),
    ]) {
      expect(panel(other)).not.toContain('Copy reply');
      expect(baliReply(other, link)).toBeNull();
    }
  });

  it('requires the bank amount to match exactly and reuses the payment key on a lost response', () => {
    const order = sale(quoted);
    for (const amount of ['', '242999', '243001', '243000.1', '15.15']) expect(baliTransfer(order, amount, '')).toBeNull();
    const transfer = baliTransfer(order, '243000', ' Bank 44 ');
    expect(transfer).toEqual({ kind: 'record', input: {
      amount_idr: 243_000, method_label: 'Bank transfer', reference: 'Bank 44', request_id: expect.stringMatching(/^[a-zA-Z0-9_-]{8,128}$/),
    } });
    expect(baliTransfer(order, 'Rp243.000', 'Bank 44')).toEqual(transfer);
    for (const other of [sale(expired), sale(paid), sale(quoted, { status: 'Void' }), sale({ ...quoted, deadline: expired.deadline })]) {
      expect(baliTransfer(other, '243000', '')).toBeNull();
      expect(panel(other)).not.toContain('Record transfer');
    }
  });

  it('keeps a timely report available for review after expiry without allowing a fresh payment', () => {
    const order = sale(expired, { payment: { ...payment, claims_pending: 1 } });
    expect(baliTransfer(order, '243000', '')).toBeNull();
    expect(baliTransfer(order, '243000', '', report)).toEqual({ kind: 'confirm', id: 'claim' });
    expect(baliTransfer(order, '243001', '', report)).toBeNull();
    for (const mismatch of [{ currency: 'USD' }, { amount_original: 242999 }, { invoice_id: 'other' }, { status: 'rejected' as const }]) {
      expect(baliTransfer(order, '243000', '', { ...report, ...mismatch })).toBeNull();
    }
    const html = panel(order, [report]);
    expect(html).toContain('Confirm transfer');
    expect(html).toContain('Reject report');
    expect(html).not.toMatch(/Check GoSend again|Switch to pickup|Record transfer|Handoff/);
  });

  it('blocks the ordinary editor and the no-charge path even if the USD fields say zero', () => {
    const local = sale(quoted, { computed_total: 0, shipping_cost_usd: 0 });
    expect(orderPlace(local)).toBe('unpaid');
    expect(canShipNoChargeOrder(local)).toBe(false);
    expect(canAddToInvoice(local)).toBe(false);
    expect(canAddToInvoice(sale(requested))).toBe(false);
    expect(quoteAcceptance(sale(requested, { quote_before_payment: true, shipping_quote_status: 'confirmed', shipping_quote_revision: 4 }))).toBeNull();
    const legacy = { ...local, bali: undefined, fulfillment_method: 'bali_pickup' as const };
    expect(canAddToInvoice(legacy)).toBe(true);
    expect(canShipNoChargeOrder(legacy)).toBe(true);
  });

  it('offers handoff only when the full amount and stock have both settled', () => {
    expect(panel(sale(paid))).toContain('Handoff');
    expect(orderWords(sale(paid), null)).toContain('Ready to book');
    for (const other of [
      sale(quoted), sale({ ...paid, paid_idr: 242999 }), sale({ ...paid, paid_idr: 242999, total_idr: 242999 }), sale(paid, { inventory_deducted: false }),
      sale(paid, { stock_exception: 'Short' }), sale(paid, { status: 'Filled' }), sale(paid, { payment_status: 'partial' }),
    ]) expect(canShip(other)).toBeFalsy();
  });

  it('requires review before cancellation and records only a full, completed refund', () => {
    expect(canCancelBali(sale(paid))).toBe(true);
    expect(canCancelBali(sale(paid, { status: 'Filled' }))).toBe(false);
    expect(canCancelBali(sale(quoted, { payment: { ...payment, claims_pending: 1 } }))).toBe(false);
    const cancelled = sale({ ...paid, state: 'cancelled' }, { status: 'Void', payment_status: 'paid', refund_required: 1 });
    const html = panel(cancelled);
    expect(html).toContain('Refund due · Rp243.000');
    expect(html).toContain('Amount returned (IDR)');
    expect(html).toContain('Record full refund');
    expect(html).not.toMatch(/Record transfer|Confirm transfer|Handoff|\$|Copy reply/);
    const recorded = { ...cancelled, refund_required: 0, refunded_usd: 15.15 };
    expect(panel(recorded)).toContain('Full refund recorded · Rp243.000');
    expect(panel(recorded)).not.toContain('Record full refund');
    expect(baliRefund(recorded, '243000')).toBeNull();
    expect(baliRefund(sale(paid), '243000')).toBeNull();
    for (const amount of ['', '0', '15.15', '203000', '242999', '243001']) expect(baliRefund(cancelled, amount)).toBeNull();
    const refund = baliRefund(cancelled, '243000');
    expect(refund).toEqual({ amount_idr: 243_000, request_id: expect.any(String) });
    expect(baliRefund(cancelled, 'Rp243.000')).toEqual(refund);
  });

  it('reports balances in their own currencies without counting a local sale twice', () => {
    const usd = { ...sale(quoted), bali: undefined };
    expect(salesTotal([sale(quoted), sale(expired)], true)).toBe('Rp243.000');
    expect(salesTotal([usd, sale(quoted)], true)).toBe('$15.15 · Rp243.000');
    expect(salesTotal([sale(paid)], false)).toBe('Rp243.000');
  });
});
