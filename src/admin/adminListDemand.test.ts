import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adminListDemand } from './adminListDemand';

describe('Manage first load', () => {
  it('starts the list used by the destination while its code loads', () => {
    for (const search of ['', '?tab=customers', '?tab=sources', '?tab=tags', '?tags=edit', '?customerId=42']) {
      expect(adminListDemand('/admin/people/', search)).toBe('customers');
    }
    expect(adminListDemand('/admin/events', '')).toBe('events');
    expect(adminListDemand('/admin/tasting-events/new/', '')).toBe('events');
  });

  it('skips unrelated rooms, detail pages and tabs which redirect', () => {
    for (const room of ['stock', 'compass', 'events/42', 'people/42', 'tasting-events', 'tasting-events/42']) {
      expect(adminListDemand('/admin/' + room, '')).toBeNull();
    }
    for (const tab of ['hosts', 'team', 'audit', 'purchase-orders']) {
      expect(adminListDemand('/admin/people', '?tab=' + tab)).toBeNull();
    }
  });

  it('loads other rooms on intent, without downloading the whole rail at idle', () => {
    const shell = readFileSync(new URL('./AdminApp.tsx', import.meta.url), 'utf8');
    expect(shell).toContain('registerRoutePreloads(ADMIN_ROOM_PAGES)');
    expect(shell.includes('preloadWhenIdle')).toBe(false);
  });

  it('keeps the stock editors and CSV parser out of the initial shell', () => {
    const shell = readFileSync(new URL('./AdminApp.tsx', import.meta.url), 'utf8');
    expect(shell.match(/^import .*from ['"].*\/(?:AddProductModal|AddToCartModal|CsvImportModal)['"]/gm)).toBeNull();
  });
});
