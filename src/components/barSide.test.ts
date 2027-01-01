import { describe, expect, it } from 'vitest';
import { standsInBack } from './barSide';

describe('standsInBack', () => {
  it('lights the person in every Manage room', () => {
    expect(standsInBack('/admin/stock', false)).toBe(true);
    expect(standsInBack('/admin', true)).toBe(true);
  });
  it('lights the person on Your Table only for someone with a Manage room', () => {
    expect(standsInBack('/account', true)).toBe(true);
    expect(standsInBack('/account', false)).toBe(false);
  });
  it('leaves the personal pages and the site to the site words', () => {
    expect(standsInBack('/account/cellar', true)).toBe(false);
    expect(standsInBack('/shop', true)).toBe(false);
    expect(standsInBack('/administer', true)).toBe(false);
  });
});
