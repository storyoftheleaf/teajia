import { describe, expect, it } from 'vitest';
import type { PurchaseTrackingRow } from '../../../lib/api';
import type { LedgerTransaction } from '../../../lib/ledgerStore';
import { amountWords, arrivable, quotedCost, readOnTheWay, supplierNote, wayCostPerGram, wayCosts, waySuppliers } from './onTheWay';

const order = (id: string, lines: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}): PurchaseTrackingRow => ({
  id, purchase: { id, vendor_name: 'Lao Cheng', vendor_id: 'v17', status: 'ordered', created_at: '2026-12-01T00:00:00Z',
    items_json: JSON.stringify(lines.map(line => ({ receipt_line_id: line.id, compass_entry_id: line.entry }))), ...extra },
  receipt: { id: `po_${id}`, state: 'ordered', source_kind: 'purchase_order', lines: lines.map(line => ({
    product_id: `p-${line.entry}`, product_name: `Tea ${line.entry}`, received_quantity: 0, cancelled_quantity: 0, unit: 'g', intended_purpose: 'working', original_cost_currency: 'CNY', ...line })) },
  attention: [], history: [], source_document: null,
} as unknown as PurchaseTrackingRow);
const arrival = (id: string, entry: string, quantity: number, extra: Record<string, unknown> = {}): PurchaseTrackingRow => ({
  id: `proposal:${id}`, purchase: null, receipt: null, attention: [], history: [], source_document: null,
  arrival_proposal: { id, compass_entry_id: entry, vendor_name: 'Lao Cheng', tea_name: `Tea ${entry}`, quantity, unit: 'g', purpose: 'working', acquisition_state: 'ordered', ...extra },
} as unknown as PurchaseTrackingRow);
const read = (tracking: PurchaseTrackingRow[], transactions: unknown[] = [], entries: unknown[] = []) =>
  readOnTheWay({ tracking, transactions: transactions as LedgerTransaction[], entries: entries as never });

describe('one row a tea', () => {
  it('keeps the exact amount due after a partial delivery', () => {
    const [row] = read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 250, received_quantity: 37.125 }])]);
    expect(amountWords(row.parts)).toBe('212.875 g');
  });

  it('counts a purchase once when it is noted in Curate and ordered at the shop', () => {
    const rows = read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 2499, original_cost_amount: 500 }]), arrival('x', 'a', 2499, { acquisition_state: 'in_transit' })]);
    expect(rows).toHaveLength(1);
    expect(rows[0].parts).toMatchObject([{ kind: 'line', quantity: 2499, covers: ['x'] }]);
    expect(rows[0].step).toBe('shipped');
  });

  it('keeps a different amount as its own purchase, under the same tea', () => {
    const [row] = read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 1071 }]), arrival('x', 'a', 2499)]);
    expect(row.parts.map(part => part.quantity)).toEqual([1071, 2499]);
    expect(amountWords(row.parts)).toBe('3,570 g');
  });

  it('puts two orders of one tea in one row, each closing only its own twin', () => {
    const rows = read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 100 }]), order('2', [{ id: 'l2', entry: 'a', expected_quantity: 100 }]), arrival('x', 'a', 100)]);
    expect(rows).toHaveLength(1);
    expect(rows[0].parts.map(part => part.covers.length)).toEqual([1, 0]);
  });
});

describe('what counts as on the way', () => {
  it('leaves out what arrived, what was cancelled, and free samples', () => {
    expect(read([
      order('1', [{ id: 'l1', entry: 'a', expected_quantity: 100, received_quantity: 100 }]),
      order('2', [{ id: 'l2', entry: 'b', expected_quantity: 100 }], { status: 'cancelled' }),
      arrival('x', 'c', 20, { purpose: 'sample' }),
    ])).toEqual([]);
  });

  it('shows only what is still due, at its share of the cost', () => {
    const [row] = read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 1000, received_quantity: 250, original_cost_amount: 400 }])]);
    expect(row.parts[0]).toMatchObject({ quantity: 750, cost: 300, currency: 'Yuan' });
    expect(wayCostPerGram(row)).toBeCloseTo(0.4);
  });

  it('lists wanted teas and draft orders as the next order, each once', () => {
    const rows = read([], [{ id: 't', direction: 'purchase', status: 'draft', counterpartyName: 'Hazel Wen', items: [{ id: 'i', name: 'B', compassEntryId: 'b', priceIsPerGram: true, quantityGrams: 500, pricePerUnit: 2, currency: 'Yuan' }] }],
      [{ id: 'a', name: 'A', status: 'want', vendorName: 'Hazel Wen' }, { id: 'b', name: 'B', status: 'want', vendorName: 'Hazel Wen' }, { id: 'c', name: 'C', status: 'want', decision: 'passed_on', vendorName: 'Hazel Wen' }]);
    expect(rows.map(row => [row.name, row.step, row.parts[0].kind])).toEqual([['A', 'next', 'want'], ['B', 'next', 'draft']]);
    expect(rows[1].parts[0].cost).toBe(1000);
    expect(arrivable(rows.flatMap(row => row.parts))).toEqual([]);
  });
});

describe('money', () => {
  it('never reads a missing price as free, and keeps a typed 0', () => {
    expect(quotedCost({ priceAmount: undefined, pricePerUnitGrams: 500, priceCurrency: 'Yuan', category: 'tea' }, 1000, 'g')).toBeNull();
    expect(quotedCost({ priceAmount: 0, pricePerUnitGrams: 500, priceCurrency: 'Yuan', category: 'tea' }, 1000, 'g')).toEqual({ cost: 0, currency: 'Yuan' });
    const rows = read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 100, original_cost_amount: 50 }, { id: 'l2', entry: 'b', expected_quantity: 100, original_cost_amount: null }])]);
    expect(wayCosts(rows.flatMap(row => row.parts))).toEqual({ totals: [{ currency: 'Yuan', amount: 50 }], missing: 1 });
  });
});

it('says each supplier in a few words', () => {
  const [zhang] = waySuppliers(read([order('1', [{ id: 'l1', entry: 'a', expected_quantity: 100 }])]));
  expect(supplierNote(zhang)).toBe('ordered');
  const [mixed] = waySuppliers(read([arrival('x', 'a', 100, { vendor_name: 'Hazel Wen' })], [], [{ id: 'b', name: 'B', status: 'want', vendorName: 'Hazel Wen' }]));
  expect(supplierNote(mixed)).toBe('1 to order');
});
