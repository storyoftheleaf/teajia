import { describe, expect, it } from 'vitest';
import type { PurchaseOrder } from '../../lib/api';
import { shopOrderIsSpend, shopOrderOf, shopOrderTotals } from './shopOrders';

/** A row as the shop's table holds it (worker/schema.sql purchase_orders). */
const row = (over: Partial<PurchaseOrder> & { id: string }): PurchaseOrder => ({
  account_id: 'acct-bali', vendor_name: 'Wang Laoshi', vendor_id: 'vendor-wang', vendor_contact: null,
  items_json: '[]', total_usd: null, display_currency: 'USD', status: 'pending', message_text: null, notes: null,
  created_at: '2026-10-08T05:00:00.000Z', updated_at: '2026-10-08T05:00:00.000Z', ...over,
} as PurchaseOrder);

const curateLines = JSON.stringify([
  { name: 'Mengku Laobanzhang', type: 'Sheng', form: 'Cake', year: 2019, quantity: 2, pricePerUnit: 1200, priceIsPerGram: false, currency: 'Yuan', compass_entry_id: 'e1', quantity_grams: 714, line_total: 2400 },
  { name: 'Jingmai Mao Cha', type: 'Sheng', quantity: 200, pricePerUnit: 4.5, priceIsPerGram: true, currency: 'Yuan' },
]);

describe('reading an order the shop holds', () => {
  it('reads Curate\'s lines: pieces and grams, each priced in its own money', () => {
    const order = shopOrderOf(row({ id: 'po-1', items_json: curateLines, total_usd: 549.3, display_currency: 'Yuan', status: 'confirmed' }));
    expect(order.items).toHaveLength(2);
    expect(order.items[0]).toMatchObject({ name: 'Mengku Laobanzhang', quantityUnits: 2, pricePerUnit: 1200, priceIsPerGram: false, currency: 'Yuan', compassEntryId: 'e1' });
    expect(order.items[1]).toMatchObject({ quantityGrams: 200, pricePerUnit: 4.5, priceIsPerGram: true });
    const totals = shopOrderTotals(order);
    expect(totals.own).toEqual([{ currency: 'Yuan', amount: 2400 + 900 }]);
    expect(totals.usd).toBe(549.3);
  });

  it('a total the shop recorded as 0 is $0: unknown is stored as NULL now, so a 0 is somebody\'s answer', () => {
    const order = shopOrderOf(row({ id: 'po-2', items_json: curateLines, total_usd: 0, display_currency: 'Yuan' }));
    expect(order.totalUsd).toBe(0);
    expect(shopOrderTotals(order).usd).toBe(0);
  });

  it('a total that is NULL or absent is unknown: a dash, never $0, never read as zero', () => {
    for (const total of [null, undefined]) {
      const po = { ...row({ id: 'po-null', items_json: '[]', display_currency: 'Yuan' }), total_usd: total } as unknown as PurchaseOrder;
      if (total === undefined) delete (po as Partial<PurchaseOrder>).total_usd;
      const order = shopOrderOf(po);
      expect(order.totalUsd).toBeNull();
      expect(shopOrderTotals(order).usd).toBeNull();
      expect(order.currency).toBe('Yuan');
    }
  });

  it('a line nobody priced makes the own-money total unknown (a total with blanks reads cheaper than the order is)', () => {
    const items = JSON.stringify([{ name: 'A', quantity: 1, pricePerUnit: 100, priceIsPerGram: false, currency: 'Yuan' }, { name: 'B', quantity: 1, pricePerUnit: null, priceIsPerGram: false, currency: 'Yuan' }]);
    const order = shopOrderOf(row({ id: 'po-3', items_json: items, total_usd: null, display_currency: 'Yuan' }));
    expect(order.items[1].unpriced).toBe(true);
    expect(shopOrderTotals(order)).toEqual({ own: null, usd: null });
  });

  it('reads the admin order builder\'s lines (product_name, quantity_grams, no price) without inventing a price', () => {
    const items = JSON.stringify([{ product_id: 'p1', product_name: 'Alishan Oolong', quantity_grams: 500 }]);
    const order = shopOrderOf(row({ id: 'po-4', items_json: items, display_currency: 'USD', status: 'pending' }));
    expect(order.items[0]).toMatchObject({ name: 'Alishan Oolong', quantityGrams: 500, unpriced: true, productId: 'p1' });
    expect(shopOrderTotals(order).own).toBeNull();
  });

  it('survives a record whose lines cannot be read', () => {
    const order = shopOrderOf(row({ id: 'po-5', items_json: '{not json' }));
    expect(order.items).toEqual([]);
    expect(order.unreadableLines).toBe(true);
    expect(shopOrderTotals(order).own).toBeNull();
  });

  it('a pending or cancelled order is not money spent', () => {
    expect(shopOrderIsSpend(shopOrderOf(row({ id: 'a', status: 'pending' })))).toBe(false);
    expect(shopOrderIsSpend(shopOrderOf(row({ id: 'b', status: 'cancelled' })))).toBe(false);
    expect(shopOrderIsSpend(shopOrderOf(row({ id: 'c', status: 'confirmed' })))).toBe(true);
  });
});
