import { describe, expect, it } from 'vitest';
import { SITE_TITLE } from './siteMeta';
import { tabTitle } from './tabTitle';

describe('tabTitle', () => {
  it('names each page of Your Table, its own children included', () => {
    expect(tabTitle('/account', '', 'YOUR_TABLE')).toBe('Your Table · Teajia');
    expect(tabTitle('/account/orders/abc', '', 'YOUR_TABLE')).toBe('Order history · Teajia');
    expect(tabTitle('/account/collections', '', 'YOUR_TABLE')).toBe('Shared collections · Teajia');
  });

  it('names a Manage page by the word its room or tab carries', () => {
    expect(tabTitle('/admin/stock', '', 'HOME')).toBe('Stock · Manage · Teajia');
    expect(tabTitle('/admin/venues', '', 'HOME')).toBe('Places · Manage · Teajia');
    expect(tabTitle('/admin/events/123', '', 'HOME')).toBe('Sessions · Manage · Teajia');
    expect(tabTitle('/admin/network', '?tab=catalog', 'HOME')).toBe('Network · Manage · Teajia');
    expect(tabTitle('/admin/nowhere', '', 'HOME')).toBe('Manage · Teajia');
  });

  it('leaves every other page to its section', () => {
    expect(tabTitle('/', '', 'HOME')).toBe(SITE_TITLE);
    expect(tabTitle('/shop', '', 'SHOP')).toBe('Shop · Teajia');
  });
});
