import { describe, expect, it } from 'vitest';
import { canShip, canShipNoChargeOrder, orderOwed, orderPlace, orderWords, quoteAcceptance, sendFromOrder, type OrderFacts } from './orderRows';
import type { SendSummary } from '../types';

const order = (over: Record<string, unknown> = {}) => ({
  id: 'o1', invoice_number: 'TJB-1', customer_name: 'Tiya', status: 'Pending', payment_status: 'unpaid', created_at: '2026-12-20 05:00:00',
  computed_total: 40, shipping_cost_usd: 0, inventory_deducted: 0, items: [], ...over,
}) as unknown as OrderFacts;
const paid = { payment_status: 'paid', inventory_deducted: 1 };

describe('shipping before acceptance', () => {
  const draft = { status: 'Draft', source_inquiry_id: 'web-1', quote_before_payment: true, shipping_quote_revision: 1 };
  it('requires a confirmed amount and a revision even when the stored cost is zero', () => {
    const requested = order({ ...draft, shipping_quote_status: 'requested' });
    expect(orderWords(requested, sendFromOrder(requested))).toEqual(['Quote needed']);
    expect(quoteAcceptance(requested)).toBeNull();
    for (const missing of [{ shipping_cost_usd: null }, { shipping_cost_usd: '' }, { shipping_cost_usd: -1 }, { shipping_cost_usd: 0.001 },
      { shipping_quote_revision: undefined }, { shipping_quote_revision: -1 }, { computed_total: null }]) {
      expect(quoteAcceptance(order({ ...draft, shipping_quote_status: 'confirmed', ...missing }))).toBeNull();
    }
  });
  it.each([0, 12.50])('reviews shipping of $%s as part of the full payment', shipping => {
    const saved = order({ ...draft, shipping_quote_status: 'confirmed', shipping_cost_usd: shipping });
    expect(quoteAcceptance(saved)).toEqual({ revision: 1, shipping, total: 40 + shipping });
    expect(orderWords(saved, sendFromOrder(saved))).toEqual(['Shipping saved']);
    expect(orderWords({ ...saved, status: 'Pending' }, sendFromOrder(saved))).toEqual(['Not opened yet']);
  });
  it('leaves another shop, pickup, and earlier tea-first orders alone', () => {
    const other = order({ ...draft, quote_before_payment: undefined, shipping_quote_status: 'requested' });
    expect(orderWords(other, null)).toEqual(['Pending request', 'Draft']);
    expect(quoteAcceptance(order({ ...other, fulfillment_method: 'bali_pickup' }))).toBeNull();
    expect(orderWords(order({ ...paid, shipping_quote_status: 'requested' }), null)).toEqual(['Tea paid, shipping quote needed']);
  });
});

describe('orderPlace', () => {
  it('puts every order under exactly one word', () => {
    expect(orderPlace(order({ status: 'Draft' }))).toBe('draft');
    expect(orderPlace(order())).toBe('unpaid');
    expect(orderPlace(order(paid))).toBe('ship');
    expect(orderPlace(order({ ...paid, status: 'Filled' }))).toBe('done');
    expect(orderPlace(order({ ...paid, status: 'Void' }))).toBe('void');
  });
  it('keeps a sent order with money still owed under Not paid', () => {
    expect(orderPlace(order({ status: 'Filled' }))).toBe('unpaid');
    expect(orderPlace(order({ ...paid, payment: { outstanding_usd: 12 } }))).toBe('unpaid');
  });
  it('sends a no charge order straight to To ship', () => {
    expect(orderPlace(order({ computed_total: 0 }))).toBe('ship');
    expect(canShipNoChargeOrder(order({ computed_total: 0 }))).toBe(true);
  });
});

describe('canShip', () => {
  it('needs the money in, the stock out and no quote open', () => {
    expect(canShip(order(paid))).toBeTruthy();
    expect(canShip(order({ ...paid, inventory_deducted: 0 }))).toBeFalsy();
    expect(canShip(order({ ...paid, shipping_quote_status: 'requested' }))).toBeFalsy();
    expect(canShip(order({ ...paid, payment: { outstanding_usd: 5 } }))).toBeFalsy();
  });
});

describe('orderWords', () => {
  const send = { ...sendFromOrder(order()), opened_times: 2, last_opened_at: '2026-12-21 05:00:00' } as SendSummary;
  it('says what the person did with the link', () => {
    expect(orderWords(order(), send)).toEqual([expect.stringMatching(/^Opened 2/)]);
  });
  it('says what needs a look first', () => {
    expect(orderWords(order({ ...paid, inventory_deducted: 0 }), null)).toEqual(['Stock not taken out yet']);
    expect(orderWords(order({ status: 'Void', refund_required: 1 }), null)).toEqual(['Cancelled \u00b7 refund due']);
  });
  it('says where the parcel is once it has gone', () => {
    const gone = { ...paid, status: 'Filled', fulfilled_at: '2026-12-21 05:00:00' };
    expect(orderWords(order(gone), send)).toEqual(['Shipped Dec 21']);
    expect(orderWords(order({ ...gone, buyer_received_at: '2026-12-22 05:00:00' }), send)).toEqual(['Received Dec 22']);
  });
});

describe('sendFromOrder', () => {
  it("takes the money from the order and the openings from the send", () => {
    const send = { ...sendFromOrder(order()), opened_times: 3, payment_status: 'unpaid' } as SendSummary;
    expect(sendFromOrder(order(paid), send)).toMatchObject({ kind: 'invoice', payment_status: 'paid', opened_times: 3, total_usd: 40 });
  });
  it('owes the whole total until the worker says otherwise', () => {
    expect(orderOwed(order())).toBe(40);
    expect(orderOwed(order({ payment: { outstanding_usd: 15 } }))).toBe(15);
    expect(orderOwed(order(paid))).toBe(0);
  });
});
