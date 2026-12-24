import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { WaitingRow, waitingFact, waitingGuide } from './WaitingRow';
import type { TeaCompassEntry } from '../TeaCompass/types';

const entry = (extra: Partial<TeaCompassEntry> = {}) => ({ id: 'tea', name: 'Old Bush Shui Xian', type: 'Oolong', status: 'noted', photos: [], priceCurrency: 'Yuan', ...extra }) as TeaCompassEntry;
const handlers = { onOpen: vi.fn(), onTaste: vi.fn() };
const row = (props: Partial<React.ComponentProps<typeof WaitingRow>>) => renderToStaticMarkup(<MemoryRouter>
  <WaitingRow entry={entry()} shown="taste" now="taste" context={{ supplier: 'Wang', shortCode: 'V1T12' }} handlers={handlers} {...props} />
</MemoryRouter>);

describe('one Waiting row', () => {
  it('says the one fact each step needs', () => {
    expect(waitingFact('taste', entry({ sampleGrams: 40 }), {})).toBe('40 g sample');
    expect(waitingFact('decide', entry({ tasting: { quality: 8 } as never }), {})).toBe('Scored 8');
    expect(waitingFact('stock', entry({ priceAmount: 380, pricePerUnitGrams: 357 }), {})).toBe('Yuan 380 for 357 g');
    expect(waitingFact('cost', entry(), { stockCost: null })).toBe('No cost yet');
    expect(waitingFact('cost', entry(), { stockCost: 0 })).toBe('Cost in, no bag weight');
  });

  it('names the supplier and code, and carries the one action', () => {
    const html = row({});
    // The line's parts are spans (a narrow row shortens the supplier first); it reads as one line.
    expect(html.replace(/<[^>]+>/g, '')).toContain('Wang · V1T12 · Sample in hand');
    expect(html).toContain('>Taste<');
    expect(row({ shown: 'decide', now: 'decide' })).toMatch(/>Reject<.*>Want</);
    expect(row({ shown: 'cost', now: 'cost', context: { stockProductId: 'p 1', stockCost: null } })).toContain('href="/admin/stock?panel=p%201"');
    expect(row({ shown: 'writeup', now: 'writeup', context: { stockProductId: 'p1' } })).toContain('/admin/stock?panel=p1&amp;part=story');
  });

  it('once a tea has moved on, the row says what is next in the same place', () => {
    expect(row({ shown: 'taste', now: 'decide' })).toContain('Next: Tasted, want it?');
    expect(row({ shown: 'writeup', now: null })).toContain('Nothing more waits on this tea');
  });

  it('a chosen tea is asked how much is wanted, never offered to Stock, once the next order is known', () => {
    const say = (order?: Parameters<typeof waitingGuide>[0]['context']['order']) => {
      const step = waitingGuide({ entry: entry(), shown: 'stock', now: 'stock', context: { supplier: 'Hazel Wen', order }, handlers, sentence: true });
      return [step.fact, step.word, step.tail].filter(Boolean).join(' ');
    };
    expect(say()).toBe('You want it. Add it to Stock when it arrives.');
    expect(say({ stage: 'wanted' })).toBe('You want it. How many grams for your next order?');
    expect(say({ stage: 'next', grams: 200, supplier: 'Hazel Wen' })).toBe('200 g on your next Hazel Wen order. Change it.');
    expect(say({ stage: 'way', supplier: 'Hazel Wen', orderedOn: '28 Nov' })).toBe('Ordered on 28 Nov from Hazel Wen. Review it when it arrives.');
    // With a route, it says where the tea is; only a landed tea is offered for review.
    expect(say({ stage: 'way', supplier: 'Hazel Wen', orderedOn: '28 Nov', leg: { leg: 'travelling', reach: 3, words: 'On the boat, due 14 Dec' } })).toBe('On the boat, due 14 Dec.');
    expect(say({ stage: 'way', leg: { leg: 'landed', reach: 4, words: 'Landed, ready to review' } })).toMatch(/^Landed, ?ready to review\.$/);
  });
});
