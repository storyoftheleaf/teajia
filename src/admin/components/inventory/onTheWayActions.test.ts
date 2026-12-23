import { beforeEach, expect, it, vi } from 'vitest';
import type { WayPart } from './onTheWay';

const calls = vi.hoisted(() => ({ arrive: vi.fn(), setArrival: vi.fn(), updateStatus: vi.fn(), setTracking: vi.fn(), updateState: vi.fn() }));
vi.mock('../../../lib/api', async original => {
  const real = await original<typeof import('../../../lib/api')>();
  return { ...real, api: { ...real.api,
    onTheWay: { ...real.api.onTheWay, arrive: calls.arrive, setArrival: calls.setArrival },
    purchaseOrders: { ...real.api.purchaseOrders, updateStatus: calls.updateStatus, setTracking: calls.setTracking },
    inventoryReceipts: { ...real.api.inventoryReceipts, updateState: calls.updateState } } };
});
import { putInStock, setWayStep, setWayTracking } from './onTheWayActions';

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
