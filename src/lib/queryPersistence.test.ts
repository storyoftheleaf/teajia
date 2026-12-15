import { describe, expect, it } from 'vitest';
import { shouldPersistQueryKey } from './queryPersistence';

describe('query disk persistence', () => {
  it('excludes private records and protected capture photos', () => {
    for (const key of [
      ['invoices-pending-summary', 'store-a', 'operator', 1],
      ['invoices-all', 'store-a', 'operator', 1],
      ['pending-attendees', 'store-a', 'operator', 1],
      ['events', 'admin', 'store-a', 'operator', 1],
      ['event-attendees', 'event-a', 'store-a', 'operator', 1],
      ['vendor-products', 'vendor-a', 'store-a', 'operator', 1],
      ['customers', 'store-a', 'operator'],
      ['products', 'store-a', 'operator'],
      ['capture-photo-bytes', 'store-a', 'operator', '/api/curate/capture/entry/photos/photo', false],
    ]) expect(shouldPersistQueryKey(key)).toBe(false);
    expect(shouldPersistQueryKey(['products', 'public'])).toBe(true);
    expect(shouldPersistQueryKey(['events', 'public', 'search'])).toBe(true);
  });

  it('keeps the public reads a return visit paints first, and nothing personal beside them', () => {
    for (const key of [
      ['tea-spaces'], ['tea-table', 'page', 'all', null], ['tea-table', 'home'], ['tea-houses', 'work'], ['network', 'stores'],
      ['main-tasting-excerpts', 'teajia-bali'],
    ]) expect(shouldPersistQueryKey(key)).toBe(true);
    for (const key of [
      ['tea-table', 'me'], ['tea-table', 'manage'], ['tea-houses', 'manage'], ['tea-houses', 'work', 'intaaya', 'draft'],
      ['network', 'adoption-queue'], ['tea-spaces', 'mine'], ['story-content', 'porcelain-and-tea', 'published'],
    ]) expect(shouldPersistQueryKey(key)).toBe(false);
  });
});
