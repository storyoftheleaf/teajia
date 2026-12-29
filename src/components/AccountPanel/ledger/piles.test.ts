import { describe, expect, it } from 'vitest';
import type { AttentionItem } from '../../../lib/attentionTypes';
import { daysWaited, orderLine, orderMeaning, ordersOf, pileWords, sumWords, waitWords, waitingWords } from './piles';

const now = Date.parse('2026-12-24T12:00:00Z');
const item = (over: Partial<AttentionItem>): AttentionItem => ({ kind: 'claim', id: 'x', label: '', meta: null, waiting_since: '2026-12-20T10:00:00Z', href: '/', ...over });

describe('the piles', () => {
  it('sorts orders into their pile, longest waiting first, a refund after the payments', () => {
    const items = [
      item({ id: 'new', waiting_since: '2026-12-23T10:00:00Z' }), item({ id: 'back', kind: 'refund', waiting_since: '2026-12-01T10:00:00Z' }),
      item({ id: 'old' }), item({ id: 'parcel', kind: 'unsent' }), item({ id: 'ask', kind: 'request' }), item({ id: 'price', kind: 'unpriced' }),
    ];
    expect(ordersOf(items, 'money').map(row => row.id)).toEqual(['old', 'new', 'back']);
    expect(ordersOf(items, 'parcels').map(row => row.id)).toEqual(['parcel']);
    expect(ordersOf(items, 'replies').map(row => row.id)).toEqual(['ask', 'price']);
  });

  it('says what each order is about in one line', () => {
    expect(orderLine(item({ method: 'Wise' }), now)).toBe('says it is paid, Wise');
    expect(orderLine(item({ kind: 'unsent', teas: ['Naka', 'Liu Bao'], stock_taken: true }), now)).toBe('two teas, paid four days ago');
    expect(orderLine(item({ kind: 'unsent', teas: ['Naka'], stock_taken: false }), now)).toBe('paid four days ago, stock not taken');
    expect(orderLine(item({ kind: 'request', teas: ['Naka', 'Liu Bao'] }), now)).toBe('asks for Naka and one more');
    expect(orderLine(item({ kind: 'unpriced', no_price: true }), now)).toBe('an order with a line unpriced');
  });

  it('explains every kind when it is opened, naming the button it carries', () => {
    expect(orderMeaning(item({ person: 'Clara Moreau', amount_usd: 155, method: 'Wise' }), now))
      .toBe('Clara pressed “I’ve sent payment” four days ago, by Wise. Look for $155 in your account. Received marks it paid, and the order moves to Parcels.');
    expect(orderMeaning(item({ kind: 'unsent', person: 'a customer', stock_taken: true }), now)).toContain('The customer paid');
    expect(orderMeaning(item({ kind: 'unsent', stock_taken: false }), now)).toContain('Take stock');
    expect(orderMeaning(item({ kind: 'unsent', stock_taken: true }), now)).toContain('Mark sent');
    expect(orderMeaning(item({ kind: 'request' }), now)).toContain('Make order');
    const note = item({ kind: 'request', note: true, teas: [] });
    expect(orderLine(note, now)).toBe('wrote about Teajia’s help');
    expect(orderMeaning(note, now)).toContain('Answered');
    expect(orderMeaning(note, now)).not.toContain('order');
    expect(orderMeaning(item({ kind: 'unpriced', no_price: true }), now)).toContain('Set price');
    expect(orderMeaning(item({ kind: 'unpriced' }), now)).toContain('Accept');
  });

  it('counts the wait in whole days and never invents one', () => {
    expect(daysWaited('2026-12-23 20:00:00', now)).toBe(0);
    expect(daysWaited('', now)).toBeNull();
    expect([0, 1, 6].map(waitWords)).toEqual(['today', 'one day', 'six days']);
  });

  it('adds up the money said to be paid, and leaves a refund out of the sum', () => {
    const orders = [item({ amount_usd: 920 }), item({ amount_usd: 177.5 }), item({ kind: 'refund', amount_usd: 84 })];
    expect(pileWords('money', { orders, count: 3 }).words).toBe('2 say they have paid, $1,097.50 · 1 refund');
    expect(sumWords(2094.5)).toBe('$2,094.50');
    expect(sumWords(1950)).toBe('$1,950');
  });

  it('is quiet on a clear day', () => {
    expect([0, 1, 57].map(waitingWords)).toEqual(['', 'one waits on you', '57 wait on you']);
  });
});
