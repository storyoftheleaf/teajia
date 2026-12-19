import { describe, expect, it } from 'vitest';
import type { AttentionItem } from '../../../lib/attentionTypes';
import { actionLabel, askFor, noteFor, waited } from './todayWords';

const item = (over: Partial<AttentionItem>): AttentionItem => ({ kind: 'claim', id: 'x', label: '', meta: null, waiting_since: '2026-11-30T00:00:00Z', href: '/', ...over });

describe('Today words', () => {
  it('names the sum on the confirm button and asks before money is confirmed', () => {
    const claim = item({ amount_usd: 64, method: 'Wise' });
    expect(actionLabel(claim)).toBe('Confirm $64');
    expect(askFor(claim)).toEqual({ question: 'Did $64.00 arrive by Wise?', yes: 'Yes, received' });
  });
  it('a line with no price opens its price, a converted draft is accepted', () => {
    expect(actionLabel(item({ kind: 'unpriced', no_price: true }))).toBe('Set price');
    expect(askFor(item({ kind: 'unpriced', no_price: true }))).toBeNull();
    expect(actionLabel(item({ kind: 'unpriced', no_price: false }))).toBe('Accept');
  });
  it('says what a request asked for, and what a paid order holds', () => {
    expect(noteFor(item({ kind: 'request', teas: ['Naka 2019', 'Liu Bao'] }))).toBe('asks for Naka 2019, Liu Bao');
    expect(noteFor(item({ kind: 'unsent', amount_usd: 86, teas: ['Jingmai'] }))).toBe('$86.00 received · Jingmai');
  });
  it('counts the wait in hours, then days', () => {
    const now = new Date('2026-11-30T00:00:00Z').getTime();
    expect(waited('2026-11-29T22:00:00Z', now)).toBe('2 h');
    expect(waited('2026-11-27T00:00:00Z', now)).toBe('3 days');
  });
});
