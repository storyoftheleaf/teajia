import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { WaitingRow, waitingFact } from './WaitingRow';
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
    expect(row({ shown: 'writeup', now: 'writeup', context: { stockProductId: 'p1' } })).toContain('/admin/products/p1/story');
  });

  it('once a tea has moved on, the row says what is next in the same place', () => {
    expect(row({ shown: 'taste', now: 'decide' })).toContain('Next: Tasted, want it?');
    expect(row({ shown: 'writeup', now: null })).toContain('Nothing more waits on this tea');
  });
});
