import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('../../lib/teaCompassStore', () => ({ useTeaCompassStore: (pick: (state: unknown) => unknown) => pick({ entries: [] }) ?? vi.fn() }));
vi.mock('./LibraryGivenName', () => ({ LibraryGivenName: () => null }));
vi.mock('../../lib/teaCompassSync', () => ({ syncCompassEntries: vi.fn() }));
vi.mock('../shared/BottomSheet', () => ({ BottomSheet: () => null }));
vi.mock('../tasting/TastingSession', () => ({ TastingSession: () => null }));
vi.mock('./PhotoCapture', () => ({ PhotoCapture: () => null }));
import { BrowseCard } from './BrowseCard';
import { createEmptyEntry } from './types';

const entry = { ...createEmptyEntry(), name: 'Silver Needle', year: 2024, type: 'White' as const, originRegion: 'Fuding', priceAmount: 70, pricePerUnitGrams: 100, sampleState: 'received' as const };
// The row's photo reads its saved frame through React Query, as it does on the
// live page, so the row is rendered inside the same provider the app gives it.
const render = (extra: Record<string, unknown> = {}) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><BrowseCard entry={entry} onEdit={() => {}} onAcquire={() => {}} onOpenDetail={() => {}} rates={[{ currency: 'Yuan', rateToUSD: 7 }]} {...extra} /></QueryClientProvider>);

describe('Library phone row', () => {
  it('makes the T code the one button that opens the tea', () => {
    const markup = render({ shortCode: 'V1T12' });
    expect(markup).toMatch(/<button[^>]*data-testid="library-card-code"[^>]*aria-label="V1T12: open details for Silver Needle"/);
  });
  it('renders a named source price, quiet harvest and preparation line, and three actions', () => {
    const markup = render();
    expect(markup).toContain('Silver Needle');
    expect(markup).toContain('>0.1<');
    expect(markup).toContain('Fuding · White');
    expect(markup).toContain('Sample ready');
    expect(markup).toContain('aria-label="Taste Silver Needle"');
    expect(markup).toContain('>Reject<');
    expect(markup).not.toContain('Save');
    expect(markup).not.toContain('Carry');
    expect(markup).not.toContain('Add to');
  });
  it('shows arrival and sample status independently without preview decoration or prose', () => {
    const markup = render({ entry: { ...entry, status: 'incoming', vendorName: 'Chosen', notes: 'Internal notes', description: 'Long story', photos: ['https://example.com/bag.jpg'] } });
    expect(markup).not.toContain('Incoming');
    expect(markup).toContain('Sample ready');
    expect(markup).toContain('Chosen');
    expect(markup).not.toContain('Internal notes');
    expect(markup).not.toContain('Long story');
    // The tea's photo shows only where the camera stood, as the photo control itself.
    expect(markup.match(/<img/g)).toHaveLength(1);
    // Inside the control: its wrapper, then the thumbnail's own frame, then the photo.
    expect(markup).toMatch(/aria-label="Photos for Silver Needle"[^>]*><span[^>]*><span[^>]*><img/);
    expect(markup, 'the thumbnail is square until a shape is chosen').toMatch(/width:calc\(var\(--space-8\) \* 1\)/);
  });
  it('keeps the camera and no photo on the classic form (?form=classic)', () => {
    vi.stubGlobal('window', { location: { search: '?tab=library&form=classic' } });
    try {
      const markup = render({ entry: { ...entry, photos: ['https://example.com/bag.jpg'] } });
      expect(markup).not.toContain('<img');
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('retains Taste and chosen state without showing order quantities', () => {
    const markup = render({ entry: { ...entry, tastingHistory: [{ data: { rating: 9 }, date: '2026-10-20' }], tasting: { rating: 9 } }, purchaseState: { status: 'ordered', quantities: [{ unit: 'g', draft: 0, ordered: 500, received: null, due: null }] } });
    expect(markup).toContain('Taste');
    expect(markup).not.toContain('library-order-ribbon');
    expect(markup).toContain('Chosen');
    expect(markup).not.toContain('Taste again');
    expect(markup).not.toContain('500g due');
    expect(markup).toContain('9/10');
  });
  it('keeps quote, quoted grams and converted unit price visible together', () => {
    const markup = render();
    expect(markup).toContain('>10.00<');
    expect(markup).toContain('>100<');
    expect(markup).toContain('>0.1<');
  });
  it('only offers Add price for a genuinely missing quote on wide cards', () => {
    const missingRate = render({ wide: true, rates: [] });
    expect(missingRate).toContain('>—<');
    expect(missingRate).not.toContain('Add price');
    expect(render({ wide: true, entry: { ...entry, priceAmount: undefined } })).toContain('Add price');
    expect(render({ wide: true, entry: { ...entry, priceAmount: 0 } })).toContain('>$0<');
  });
  it('keeps receipt quantities out of the Library label', () => {
    const markup = render({ purchaseState: { status: 'partially_received', quantities: [{ unit: 'g', draft: 0, ordered: 500, received: 200, due: 250 }] } });
    for (const value of ['500g', '200g', '250g']) expect(markup).not.toContain(value);
    expect(markup).not.toContain('300g');
    const unavailable = render({ purchaseStatusUnknown: 'Purchase status unavailable', purchaseState: { status: 'received', quantities: [{ unit: 'g', ordered: 500, received: 500, due: 0 }] } });
    expect(unavailable).not.toContain('500g');
    expect(unavailable).toContain('Purchase status unavailable');
  });
  it('does not label a whole quote as a price per gram when weight is absent', () => {
    const markup = render({ entry: { ...entry, pricePerUnitGrams: null } });
    expect(markup).toContain('>Add<');
    expect(markup).toContain('>—<');
    expect(markup).toContain('Per gram unknown');
    expect(markup).toContain('>10.00<');
    expect(markup).not.toContain('>0.1<');
  });
  it('asks before using an existing pack weight as the quote basis', () => {
    const markup = render({ entry: { ...entry, pricePerUnitGrams: null, packSizeGrams: 357 } });
    expect(markup).toContain('Confirm quoted grams for Silver Needle');
    expect(markup).toContain('>—<');
    expect(markup).not.toContain('>357<');
  });
  it('offers a positive choice and makes it selected for ordered tea', () => {
    expect(render()).toContain('aria-pressed="false"');
    expect(render()).not.toContain('data-chosen-marker');
    const selected = render({ entry: { ...entry, decision: 'selected' } });
    expect(selected).toContain('aria-pressed="true"');
    expect(selected).not.toContain('data-chosen-marker');
    expect(selected).toContain('library-choose');
    expect(selected).toContain('Chosen');
    const chosen = render({ entry: { ...entry, status: 'incoming' } });
    expect(chosen).toContain('aria-pressed="true"');
    expect(chosen).not.toContain('data-chosen-marker');
    expect(chosen).toContain('Already ordered. Open order details');
    const rejected = render({ entry: { ...entry, decision: 'passed_on' } });
    expect(rejected).toContain('>Restore<');
    expect(rejected).not.toContain('aria-pressed');
  });
  it('puts an editable missing year below the full-width title', () => {
    const markup = render({ entry: { ...entry, year: undefined, ageQuoted: null } });
    expect(markup).toContain('Add year');
    expect(markup).toContain('Edit year for Silver Needle');
    expect(markup.indexOf('library-card-subrow')).toBeLessThan(markup.indexOf('library-card-year'));
  });
  it('hides mutations in the read-only preview', () => {
    const markup = render({ readOnly: true });
    expect(markup).not.toContain('>Reject<');
    expect(markup).not.toContain('aria-label="Edit quote');
    expect(markup).toContain('Add information for Silver Needle');
  });
  it('retains tea type accents without merging adjacent card backgrounds', () => {
    const white = render();
    const green = render({ entry: { ...entry, type: 'Green' } });
    const wash = (markup: string) => markup.match(/--library-accent:([^;" ]+)/)?.[1];
    expect(wash(white)).toBeTruthy();
    expect(wash(white)).not.toBe(wash(green));
  });
});

describe('Library card sample batch', () => {
  it('names the batch a sample came from and links to it', () => {
    const markup = render({ entry: { ...entry, isSample: true, sampleSetId: 'set-1' }, sampleBatch: 'Spring sourcing', onOpenSampleBatch: () => {} });
    expect(markup).toContain('library-sample-batch');
    expect(markup).toContain('Spring sourcing');
  });
  it('shows no batch line for a tea outside any batch, or where nobody can open one', () => {
    expect(render({ sampleBatch: 'Spring sourcing', onOpenSampleBatch: () => {} })).not.toContain('library-sample-batch');
    expect(render({ entry: { ...entry, sampleSetId: 'set-1' }, sampleBatch: 'Spring sourcing' })).not.toContain('library-sample-batch');
  });
});
