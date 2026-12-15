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

  it('keeps the stores a return visit paints first, and nothing personal or revocable beside them', () => {
    expect(shouldPersistQueryKey(['network', 'stores'])).toBe(true);
    for (const key of [
      ['tea-table', 'page', 'all', null], ['tea-table', 'home'], ['tea-table', 'me'], ['tea-houses', 'work'], ['tea-spaces'],
      ['main-tasting-excerpts', 'teajia-bali'], ['network', 'adoption-queue'], ['story-content', 'porcelain-and-tea', 'published'],
    ]) expect(shouldPersistQueryKey(key)).toBe(false);
  });
});
