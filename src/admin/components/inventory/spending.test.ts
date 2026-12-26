import { describe, expect, it } from 'vitest';
import type { PurchaseTrackingRow } from '../../../lib/api';
import type { LedgerTransaction } from '../../../lib/ledgerStore';
import type { ExchangeRate } from '../../types';
import { readSpending, spendOrders } from './spending';

const rates = [{ currency: 'USD', rateToUSD: 1 }, { currency: 'Yuan', rateToUSD: 7 }] as unknown as ExchangeRate[];
const line = (id: string, cost: number | null, more = {}) => ({ id, product_id: `p-${id}`, product_name: `Tea ${id}`, expected_quantity: 100, received_quantity: 0, cancelled_quantity: 0, unit: 'g', original_cost_amount: cost, original_cost_currency: cost === null ? null : 'CNY', ...more });
const row = (id: string, purchase: object | null, lines: object[] | null, receipt = {}) => ({
  id, attention: [], history: [], source_document: null,
  purchase: purchase && { id, vendor_name: 'Mountain Gate', status: 'ordered', display_currency: 'Yuan', created_at: '2026-12-01T00:00:00Z', items_json: '[]', total_usd: null, ...purchase },
  receipt: lines && { id: `r-${id}`, state: 'ordered', created_at: '2026-08-31T00:00:00Z', vendor_name: 'Old Street', lines, ...receipt },
}) as unknown as PurchaseTrackingRow;
const read = (rows: PurchaseTrackingRow[], transactions: LedgerTransaction[] = []) => readSpending(spendOrders(rows, transactions), rates, new Date('2026-12-26T00:00:00Z'));

describe('what the shop has spent', () => {
  it('adds every order in the money it was paid in, by month and by supplier', () => {
    const spent = read([row('a', {}, [line('1', 640), line('2', 1200)]), row('b', null, [line('3', 1150)], { state: 'received' }), row('c', { created_at: '2025-11-30T00:00:00Z' }, [line('4', 10)])]);
    expect(spent).toMatchObject({ orders: 3, currency: 'Yuan', total: 3000, missing: [] });
    expect(spent.months.map(month => [month.label, month.amount])).toEqual([['December', 1840], ['August', 1150], ['November 2025', 10]]);
    expect(spent.suppliers).toEqual([{ name: 'Mountain Gate', amount: 1850 }, { name: 'Old Street', amount: 1150 }]);
  });

  it('leaves out what was cancelled or never placed, and a tea only noted by hand', () => {
    const spent = read([row('a', { status: 'cancelled' }, [line('1', 640)]), row('b', { status: 'pending' }, null), row('c', {}, [line('2', 200, { cancelled_quantity: 50 })]),
      { id: 'proposal:x', purchase: null, receipt: null, attention: [], history: [], source_document: null, arrival_proposal: { id: 'x' } } as unknown as PurchaseTrackingRow]);
    expect(spent).toMatchObject({ orders: 1, total: 100 });
  });

  it('names a tea nobody priced and still counts the rest; a typed 0 is an amount', () => {
    const spent = read([row('a', {}, [line('1', 640), line('2', null)]), row('b', {}, [line('3', 0)])]);
    expect(spent.total).toBe(640);
    expect(spent.missing.map(order => order.gaps)).toEqual([[{ lineId: '2', name: 'Tea 2' }]]);
  });

  it('reads an order without a receipt from its own list, whoever wrote it', () => {
    const items = [{ product_id: 'x', line_total: 480, currency: 'Yuan' }, { name: 'Loose', pricePerUnit: 0.4, quantity: 1000, currency: 'Yuan' }, { name: 'Unsaid', quantity: 10 }];
    const spent = read([row('a', { items_json: JSON.stringify(items) }, null)]);
    expect(spent.total).toBe(880);
    expect(spent.missing[0].gaps).toEqual([{ lineId: null, name: 'Unsaid' }]);
  });

  it('falls back to the order\'s recorded total, and turns two moneys into the one used most', () => {
    const spent = read([row('a', {}, [line('1', 700)]), row('b', {}, [line('2', 300)]), row('c', { total_usd: 100, display_currency: 'USD' }, [line('3', null)])]);
    expect(spent).toMatchObject({ currency: 'Yuan', total: 1700, missing: [] });
  });

  it('never lets a recorded total of 0 hide a tea nobody priced, and reads the price an older order wrote only on its own list', () => {
    expect(read([row('a', { total_usd: 0, display_currency: 'USD' }, [line('1', null)])])).toMatchObject({ total: 0, missing: [{ id: 'a' }] });
    expect(read([row('a', { total_usd: 0, display_currency: 'USD' }, null)])).toMatchObject({ total: 0, missing: [] });
    const items = [{ receipt_line_id: '2', pricePerUnit: 2, quantity: 100, currency: 'Yuan' }];
    expect(read([row('b', { items_json: JSON.stringify(items) }, [line('2', null)])])).toMatchObject({ total: 200, missing: [] });
  });

  it('never reads a money with no rate at one', () => {
    const spent = read([row('a', {}, [line('1', 700)]), row('b', {}, [line('2', 90000, { original_cost_currency: 'IDR' })])]);
    expect(spent).toMatchObject({ total: 700, noRate: { IDR: 1 } });
  });

  it('counts an order confirmed on this device only while the shop does not have it', () => {
    const tx = (id: string, purchaseOrderId?: string) => ({ id, direction: 'purchase', status: 'confirmed', counterpartyName: 'Fair', currency: 'Yuan', createdAt: '2026-12-02', photos: [], purchaseOrderId,
      items: [{ id: 'i', name: 'Cake', pricePerUnit: 50, priceIsPerGram: false, quantityUnits: 2, currency: 'Yuan' }] }) as unknown as LedgerTransaction;
    expect(read([row('a', {}, [line('1', 700)])], [tx('t1', 'a'), tx('t2')])).toMatchObject({ orders: 2, total: 800 });
  });
});
