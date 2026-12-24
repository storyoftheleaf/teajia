import { beforeEach, describe, expect, it } from 'vitest';
import { useLedgerStore } from '../../lib/ledgerStore';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { addToNextOrder, nextOrderFacts, orderAmountWords, orderLeg, orderLegRows, takeOffNextOrder, typedGrams } from './nextOrder';
import type { LogisticsOrder, LogisticsShipment } from '../../lib/logisticsTypes';
import type { TeaCompassEntry } from './types';

const put = (over: Partial<TeaCompassEntry> & { id: string }) => {
  const entry = { name: 'Tea', category: 'tea', status: 'noted', decision: 'selected', priceCurrency: 'Yuan', priceAmount: 1200, pricePerUnitGrams: 1000, vendorName: 'Hazel Wen', vendorId: 'v1', ...over } as TeaCompassEntry;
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
    expect(nextOrderFacts(tea, 'chosen', orders())).toEqual({ stage: 'wanted', supplier: 'Hazel Wen' });
    expect(orders()).toHaveLength(0);
  });

  it('the amount goes on the supplier\'s one draft order, through Buy\'s own door', () => {
    const a = put({ id: 'a' });
    const b = put({ id: 'b', name: 'B' });
    const first = addToNextOrder('a', 200);
    expect(addToNextOrder('b', 50)).toBe(first);
    expect(orders()).toHaveLength(1);
    expect(orders()[0].items.map(item => item.quantityGrams)).toEqual([200, 50]);
    expect(nextOrderFacts(a, 'draft', orders())).toEqual({ stage: 'next', supplier: 'Hazel Wen', grams: 200 });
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

  it('a loose tea with no price yet keeps the grams, and takes its price later', () => {
    const loose = put({ id: 'l', priceAmount: undefined, pricePerUnitGrams: undefined });
    addToNextOrder('l', 500);
    expect(orders()[0].items[0]).toMatchObject({ quantityGrams: 500, priceIsPerGram: true, unpriced: true });
    expect(orders()[0].items[0].quantityUnits).toBeUndefined();
    expect(nextOrderFacts(loose, 'draft', orders()).grams).toBe(500);
    addToNextOrder('l', 300);
    expect(orders()[0].items[0].quantityGrams).toBe(300);
    useTeaCompassStore.setState(s => ({ entries: s.entries.map(entry => ({ ...entry, priceAmount: 120, pricePerUnitGrams: 100 })) }));
    addToNextOrder('l', 300);
    expect(orders()[0].items[0]).toMatchObject({ quantityGrams: 300, pricePerUnit: 1.2, priceIsPerGram: true });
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
    expect(nextOrderFacts(tea, 'ordered', orders())).toEqual({ stage: 'way', supplier: 'Hazel Wen', orderedOn: '28 Nov', grams: 500 });
  });

  it('a typed amount is grams or nothing', () => {
    expect(typedGrams('200')).toBe(200);
    expect(typedGrams('1,000')).toBe(1000);
    expect(typedGrams('')).toBeNull();
    expect(typedGrams('0')).toBeNull();
    expect(typedGrams('lots')).toBeNull();
  });
});

describe('where an ordered tea is', () => {
  const order = (over: Partial<LogisticsOrder> = {}) => ({ purchase_id: 'po1', inbound_courier: 'SF', inbound_tracking_number: 'SF1482007364821', logistics_arrived_at: null, ...over } as LogisticsOrder);
  const shipment = (over: Partial<LogisticsShipment> = {}, line: { purchase_id?: string; product_id?: string; quantity?: number; received_quantity?: number } = {}) => ({
    id: 's1', state: 'draft', mode: 'sea', eta: null, lines: [{ purchase_id: 'po1', product_id: 'p1', quantity: 500, received_quantity: 0, ...line }], ...over,
  } as LogisticsShipment);

  it('says nothing until the shop has a route for the order', () => {
    expect(orderLeg(null)).toBeNull();
    expect(orderLeg({})).toBeNull();
    expect(orderLeg({ shipment: shipment({ state: 'cancelled' }) })).toBeNull();
  });

  it('leg 1: to the forwarder, with the courier and the end of its tracking number', () => {
    expect(orderLeg({ order: order() })).toEqual({ leg: 'to-forwarder', reach: 1, words: 'To the forwarder, SF …4821' });
    expect(orderLeg({ order: order({ inbound_courier: null }) })?.words).toBe('To the forwarder, …4821');
    expect(orderLeg({ order: order({ inbound_tracking_number: null }) })?.words).toBe('To the forwarder, SF');
    expect(orderLeg({ order: order({ inbound_courier: ' ', inbound_tracking_number: '' }) })?.words).toBe('To the forwarder');
    expect(orderLeg({ order: order({ inbound_tracking_number: '4821' }) })?.words).toBe('To the forwarder, SF 4821');
  });

  it('at the forwarder, waiting for the boat or the plane', () => {
    const arrived = order({ logistics_arrived_at: '2026-11-24T09:00:00.000Z' });
    expect(orderLeg({ order: arrived })).toEqual({ leg: 'at-forwarder', reach: 2, words: 'At the forwarder' });
    expect(orderLeg({ order: arrived, route: 'sea' })?.words).toBe('At the forwarder, waiting for the boat');
    expect(orderLeg({ order: arrived, shipment: shipment() })?.words).toBe('At the forwarder, waiting for the boat');
    expect(orderLeg({ order: arrived, shipment: shipment({ mode: 'air' }), route: 'sea' })?.words).toBe('At the forwarder, waiting for the plane');
    // A cancelled shipment leaves the tea where it was.
    expect(orderLeg({ order: arrived, shipment: shipment({ state: 'cancelled', mode: 'air' }) })?.words).toBe('At the forwarder');
    // On a shipment being packed, it is at the forwarder even if nobody marked it arrived.
    expect(orderLeg({ order: order(), shipment: shipment() })?.leg).toBe('at-forwarder');
  });

  it('leg 2: on the boat or the plane, with the day it is due', () => {
    expect(orderLeg({ shipment: shipment({ state: 'in_transit', eta: '2026-12-14' }) })).toEqual({ leg: 'travelling', reach: 3, words: 'On the boat, due 14 Dec' });
    expect(orderLeg({ shipment: shipment({ state: 'in_transit', mode: 'air' }) })?.words).toBe('On the plane');
    expect(orderLeg({ shipment: shipment({ state: 'in_transit', eta: 'soon' }) })?.words).toBe('On the boat');
  });

  it('leg 3: landed once the shipment, or this tea\'s line of it, is received', () => {
    expect(orderLeg({ shipment: shipment({ state: 'received' }) })).toEqual({ leg: 'landed', reach: 4, words: 'Landed, ready to review' });
    const part = shipment({ state: 'partially_received', eta: '2026-12-14' });
    expect(orderLeg({ shipment: part, line: { quantity: 500, received_quantity: 500 } })?.leg).toBe('landed');
    expect(orderLeg({ shipment: part, line: { quantity: 500, received_quantity: 200 } })?.words).toBe('On the boat, due 14 Dec');
  });

  it('no card words carry an em dash', () => {
    const all = [orderLeg({ order: order() }), orderLeg({ order: order(), shipment: shipment() }), orderLeg({ shipment: shipment({ state: 'in_transit', eta: '2026-12-14' }) }), orderLeg({ shipment: shipment({ state: 'received' }) })];
    expect(all.map(leg => leg!.words).join(' ')).not.toMatch(/[\u2013\u2014]/);
  });

  it('picks one purchase order\'s rows out of the shop\'s list', () => {
    const tracking = { orders: [order(), order({ purchase_id: 'po2' })], shipments: [shipment({ id: 'other' }, { purchase_id: 'po2' }), shipment({ id: 'mine', state: 'in_transit' })] };
    expect(orderLegRows(tracking, undefined)).toBeNull();
    expect(orderLegRows(tracking, 'po9')).toBeNull();
    expect(orderLegRows(null, 'po1')).toBeNull();
    const rows = orderLegRows(tracking, 'po1', 'p1', 'sea')!;
    expect((rows.order as LogisticsOrder).purchase_id).toBe('po1');
    expect((rows.shipment as LogisticsShipment).id).toBe('mine');
    expect(rows.line).toMatchObject({ quantity: 500, received_quantity: 0 });
    expect(rows.route).toBe('sea');
  });

  it('a tea split over two shipments is where its slowest part is, and a cancelled one is not counted', () => {
    const tracking = { orders: [], shipments: [
      shipment({ id: 'landed', state: 'received' }, { received_quantity: 500 }),
      shipment({ id: 'gone', state: 'cancelled' }),
      shipment({ id: 'sea', state: 'in_transit', eta: '2026-12-14' }),
    ] };
    expect(orderLeg(orderLegRows(tracking, 'po1'))?.words).toBe('On the boat, due 14 Dec');
  });

  it('an ordered tea carries its leg, read through the order\'s purchase order', () => {
    const tea = put({ id: 'a' });
    const tx = addToNextOrder('a', 500)!;
    useLedgerStore.getState().confirmTransaction(tx);
    useLedgerStore.setState(s => ({ transactions: s.transactions.map(row => ({ ...row, purchaseOrderId: 'po1' })) }));
    expect(nextOrderFacts(tea, 'ordered', orders()).leg).toBeUndefined();
    expect(nextOrderFacts(tea, 'ordered', orders(), { orders: [order()], shipments: [] }).leg?.words).toBe('To the forwarder, SF …4821');
  });
});
