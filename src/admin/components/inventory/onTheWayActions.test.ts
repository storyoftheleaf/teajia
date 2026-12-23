import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WayPart } from './onTheWay';

const calls = vi.hoisted(() => ({ arrive: vi.fn(), setArrival: vi.fn(), updateStatus: vi.fn(), setTracking: vi.fn(), updateState: vi.fn(), create: vi.fn(), cancelRemaining: vi.fn(), propose: vi.fn(), reject: vi.fn() }));
vi.mock('../../../lib/api', async original => {
  const real = await original<typeof import('../../../lib/api')>();
  return { ...real, api: { ...real.api,
    onTheWay: { ...real.api.onTheWay, arrive: calls.arrive, setArrival: calls.setArrival },
    purchaseOrders: { ...real.api.purchaseOrders, updateStatus: calls.updateStatus, setTracking: calls.setTracking, create: calls.create },
    inventoryReceipts: { ...real.api.inventoryReceipts, updateState: calls.updateState, cancelRemaining: calls.cancelRemaining },
    compass: { ...real.api.compass, proposeReceipt: calls.propose, rejectReceiptProposal: calls.reject } } };
});
import { useLedgerStore } from '../../../lib/ledgerStore';
import { useTeaCompassStore } from '../../../lib/teaCompassStore';
import type { TeaCompassEntry } from '../../../components/curate/types';
import { putInStock, putOnTheWay, sayHowMuch, setWayStep, setWayTracking, takeOffTheWay } from './onTheWayActions';

const part = (id: string, extra: Partial<WayPart> = {}) => ({ key: id, id, kind: 'arrival', name: id, orderId: null, receiptId: null, entryId: null, covers: [], quantity: 500, unit: 'g', step: 'ordered', ...extra }) as WayPart;
beforeEach(() => { for (const call of Object.values(calls)) call.mockReset().mockResolvedValue({ sample_grams_joined: 0 }); });

it('keeps going past a tea that fails, and a retry carries the same key so nothing goes in twice', async () => {
  calls.arrive.mockResolvedValueOnce({ sample_grams_joined: 18 }).mockRejectedValueOnce(new Error('No answer')).mockResolvedValue({ sample_grams_joined: 0 });
  const came = ['a', 'b', 'c'].map(id => ({ part: part(id), quantity: 480, rest: 'none' as const }));
  const first = await putInStock(came, 'tap', () => {});
  expect(first.done.map(item => item.id)).toEqual(['a', 'c']);
  expect(first.failed).toMatchObject([{ part: { id: 'b' }, why: 'No answer' }]);
  expect(first.sampleGrams).toBe(18);
  await putInStock([came[1]], 'tap', () => {});
  expect(calls.arrive.mock.calls.map(([body]) => body.idempotency_key)).toEqual(['tap:a', 'tap:b', 'tap:c', 'tap:b']);
});

it('moves an order once however many teas it holds, and the arrivals it covers with it', async () => {
  await setWayStep([part('l1', { kind: 'line', orderId: 'o', receiptId: 'r', covers: ['x'] }), part('l2', { kind: 'line', orderId: 'o', receiptId: 'r' })], 'shipped');
  expect(calls.updateStatus.mock.calls).toEqual([['o', 'shipped']]);
  expect(calls.setArrival.mock.calls).toEqual([['x', { step: 'in_transit' }]]);
});

it('marks a parcel shipped when it gets a number, and not when the number is taken off', async () => {
  const parts = [part('l1', { kind: 'line', orderId: 'o' }), part('l2', { kind: 'line', orderId: 'o' })];
  await setWayTracking(parts, ' SF1 ');
  await setWayTracking(parts, '');
  expect(calls.setTracking.mock.calls).toEqual([['o', 'SF1'], ['o', '']]);
  expect(calls.updateStatus.mock.calls).toEqual([['o', 'shipped']]);
});

describe('how much to order, typed on the tea', () => {
  const lines = () => useLedgerStore.getState().transactions.flatMap(tx => tx.items);
  const wanted = (id: string, extra: Partial<TeaCompassEntry>) => {
    const entry = { id, name: id, category: 'tea', status: 'want', decision: 'selected', priceCurrency: 'Yuan', priceAmount: 1200, pricePerUnitGrams: 1000, vendorName: 'Huang Wei', vendorId: 'v1', ...extra } as TeaCompassEntry;
    useTeaCompassStore.setState({ entries: [entry], pendingEntries: [] });
    return part(id, { kind: 'want', entryId: id, step: 'next', quantity: null, unit: extra.category === 'teaware' ? 'unit' : 'g' });
  };
  beforeEach(() => useLedgerStore.setState({ transactions: [], activeTransactionId: null }));

  it('goes on the next order, changes there, and comes off when emptied', () => {
    const tea = wanted('white', {});
    sayHowMuch(tea, 500);
    expect(lines()).toMatchObject([{ quantityGrams: 500 }]);
    sayHowMuch({ ...tea, kind: 'draft' }, 300);
    expect(lines()).toMatchObject([{ quantityGrams: 300 }]);
    sayHowMuch({ ...tea, kind: 'draft' }, null);
    expect(lines()).toHaveLength(0);
    expect(useTeaCompassStore.getState().getEntry('white')).toBeTruthy();
  });

  it('never orders 714 cakes when he types 714 grams of a tea sold by the cake', () => {
    sayHowMuch(wanted('cake', { form: 'Cake', priceAmount: 380, pricePerUnitGrams: 357 }), 714);
    expect(lines()).toMatchObject([{ priceIsPerGram: false, quantityUnits: 2 }]);
  });

  it('counts teaware in pieces', () => {
    sayHowMuch(wanted('cup', { category: 'teaware', pricePerUnitGrams: undefined }), 6);
    expect(lines()[0].quantityUnits).toBe(6);
  });
});

describe('put on the way, and taken off', () => {
  const known = (status: string, transactions: unknown[] = []) => {
    useTeaCompassStore.setState({ entries: [{ id: 'e', name: 'Yiwu', category: 'tea', status, decision: 'selected', vendorName: 'Huang Wei', vendorId: 'v1', priceCurrency: 'Yuan', priceAmount: 1200, pricePerUnitGrams: 1000 } as TeaCompassEntry], pendingEntries: [] });
    useLedgerStore.setState({ transactions: transactions as never, activeTransactionId: null });
  };
  const status = () => useTeaCompassStore.getState().getEntry('e')?.status;
  const choice = { id: 'e', name: 'Yiwu', vendor: 'Huang Wei', ware: false, product: null, entryId: 'e' };

  it('a tea bought now leaves Next order, so it is never ordered twice', async () => {
    known('want');
    sayHowMuch(part('e', { kind: 'want', entryId: 'e' }), 500);
    calls.propose.mockResolvedValue({ id: 'noted' });
    await putOnTheWay(choice, 500, 'shipped', 'tap');
    expect(calls.setArrival.mock.calls).toEqual([['noted', { step: 'in_transit' }]]);
    expect(useLedgerStore.getState().transactions.flatMap(tx => tx.items)).toHaveLength(0);
    expect(status()).toBe('incoming');
  });

  it('a tea the shop could not match is said, and the order it opened goes', async () => {
    calls.create.mockResolvedValue({ id: 'po', receipt_id: null, unresolved_items: [{ index: 0, reason: 'No match' }] });
    await expect(putOnTheWay({ ...choice, entryId: null, product: { id: 'p', type: 'White' } as never }, 300, 'ordered', 'tap')).rejects.toThrow('No match');
    expect(calls.updateStatus.mock.calls).toEqual([['po', 'cancelled']]);
  });

  it('taking the rest off cancels each purchase once; leaf already here stays in stock', async () => {
    known('incoming');
    await takeOffTheWay([part('l', { kind: 'line', entryId: 'e', covers: ['x'] }), part('a', { entryId: 'e' })], { held: true, still: false });
    expect(calls.cancelRemaining.mock.calls).toEqual([['l']]);
    expect(calls.reject.mock.calls).toEqual([['x'], ['a']]);
    expect(status()).toBe('in_stock');
  });

  it('a tea also on Next order stays wanted', async () => {
    known('want');
    await takeOffTheWay([part('a', { entryId: 'e' })], { held: false, still: true });
    expect(status()).toBe('want');
  });
});
