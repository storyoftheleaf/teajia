import { describe, expect, it } from 'vitest';
import { barShowsBack } from './barSide';

describe('barShowsBack', () => {
  it('shows the back words in every Manage room', () => {
    expect(barShowsBack('/admin/stock', false)).toBe(true);
    expect(barShowsBack('/admin', true)).toBe(true);
  });
  it('shows the back words on Your Table only for someone with a Manage room', () => {
    expect(barShowsBack('/account', true)).toBe(true);
    expect(barShowsBack('/account', false)).toBe(false);
  });
  it('keeps the site words on the personal pages and the site', () => {
    expect(barShowsBack('/account/cellar', true)).toBe(false);
    expect(barShowsBack('/shop', true)).toBe(false);
    expect(barShowsBack('/administer', true)).toBe(false);
  });
});
