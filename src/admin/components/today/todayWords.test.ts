import { describe, expect, it } from 'vitest';
import type { AttentionItem } from '../../../lib/attentionTypes';
import { actionLabel, askFor } from './todayWords';

const item = (over: Partial<AttentionItem>): AttentionItem => ({ kind: 'claim', id: 'x', label: '', meta: null, waiting_since: '2026-11-30T00:00:00Z', href: '/', ...over });

describe('Today words', () => {
  it('asks before money is confirmed, naming the sum', () => {
    const claim = item({ amount_usd: 64, method: 'Wise' });
    expect(actionLabel(claim)).toBe('Received');
    expect(askFor(claim)).toEqual({ question: 'Did $64.00 arrive by Wise?', yes: 'Yes, received' });
  });
  it('a line with no price opens its price, a converted draft is accepted', () => {
    expect(actionLabel(item({ kind: 'unpriced', no_price: true }))).toBe('Set price');
    expect(askFor(item({ kind: 'unpriced', no_price: true }))).toBeNull();
    expect(actionLabel(item({ kind: 'unpriced', no_price: false }))).toBe('Accept');
  });
});
