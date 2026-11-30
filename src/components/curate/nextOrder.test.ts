import { beforeEach, describe, expect, it } from 'vitest';
import { useLedgerStore } from '../../lib/ledgerStore';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { addToNextOrder, nextOrderFacts, orderAmountWords, takeOffNextOrder, typedGrams } from './nextOrder';
import type { TeaCompassEntry } from './types';

const put = (over: Partial<TeaCompassEntry> & { id: string }) => {
  const entry = { name: 'Tea', category: 'tea', status: 'noted', decision: 'selected', priceCurrency: 'Yuan', priceAmount: 1200, pricePerUnitGrams: 1000, vendorName: 'Huang Wei', vendorId: 'v1', ...over } as TeaCompassEntry;
  useTeaCompassStore.setState(s => ({ entries: [...s.entries, entry] }));
  return entry;
};
const orders = () => useLedgerStore.getState().transactions;

describe('a wanted tea and its supplier\'s next order', () => {
  beforeEach(() => {
    useLedgerStore.setState({ transactions: [], activeTransactionId: null });
    useTeaCompassStore.setState({ entries: [], pendingEntries: [] });
  });

  it('wanting a tea orders nothing', () => {
    const tea = put({ id: 'a' });
    expect(nextOrderFacts(tea, 'chosen', orders())).toEqual({ stage: 'wanted', supplier: 'Huang Wei' });
    expect(orders()).toHaveLength(0);
  });

  it('the amount goes on the supplier\'s one draft order, through Buy\'s own door', () => {
    const a = put({ id: 'a' });
    const b = put({ id: 'b', name: 'B' });
    const first = addToNextOrder('a', 200);
    expect(addToNextOrder('b', 50)).toBe(first);
    expect(orders()).toHaveLength(1);
    expect(orders()[0].items.map(item => item.quantityGrams)).toEqual([200, 50]);
    expect(nextOrderFacts(a, 'draft', orders())).toEqual({ stage: 'next', supplier: 'Huang Wei', grams: 200 });
    expect(orderAmountWords(nextOrderFacts(b, 'draft', orders()))).toBe('50 g');
  });

  it('changing the amount changes the line, never adds a second one', () => {
    put({ id: 'a' });
    addToNextOrder('a', 200);
    addToNextOrder('a', 300);
    expect(orders()[0].items).toHaveLength(1);
    expect(orders()[0].items[0].quantityGrams).toBe(300);
  });

  it('a tea priced by the piece is ordered in whole pieces', () => {
    const cake = put({ id: 'c', form: 'Cake', priceAmount: 380, pricePerUnitGrams: 357 });
    addToNextOrder('c', 400);
    expect(orders()[0].items[0]).toMatchObject({ quantityUnits: 1, priceIsPerGram: false });
    addToNextOrder('c', 1000);
    expect(orders()[0].items[0].quantityUnits).toBe(3);
    expect(nextOrderFacts(cake, 'draft', orders()).grams).toBe(1071);
  });

  it('taken off the order, the tea is still wanted and an emptied order goes', () => {
    const tea = put({ id: 'a' });
    addToNextOrder('a', 200);
    takeOffNextOrder('a');
    expect(orders()).toHaveLength(0);
    const after = useTeaCompassStore.getState().entries.find(entry => entry.id === 'a')!;
    expect(after.decision).toBe('selected');
    expect(after.status).toBe('noted');
    expect(nextOrderFacts(tea, 'chosen', orders()).stage).toBe('wanted');
  });

  it('an order placed says its day and supplier', () => {
    const tea = put({ id: 'a' });
    const tx = addToNextOrder('a', 500)!;
    useLedgerStore.getState().confirmTransaction(tx);
    useLedgerStore.setState(s => ({ transactions: s.transactions.map(order => ({ ...order, updatedAt: '2026-11-28T09:00:00.000Z' })) }));
    expect(nextOrderFacts(tea, 'ordered', orders())).toEqual({ stage: 'way', supplier: 'Huang Wei', orderedOn: '28 Nov', grams: 500 });
  });

  it('a typed amount is grams or nothing', () => {
    expect(typedGrams('200')).toBe(200);
    expect(typedGrams('1,000')).toBe(1000);
    expect(typedGrams('')).toBeNull();
    expect(typedGrams('0')).toBeNull();
    expect(typedGrams('lots')).toBeNull();
  });
});
