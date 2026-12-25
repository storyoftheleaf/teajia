import { describe, expect, it } from 'vitest';
import { hasSiteFooter } from './routes';

describe('hasSiteFooter', () => {
  it('closes every page but Home, the ones no section owns included', () => {
    for (const path of ['/read', '/shop', '/events', '/advise', '/account', '/tea-table', '/tea-houses', '/people/someone', '/wisdom/marks', '/contact', '/privacy']) {
      expect(hasSiteFooter(path), path).toBe(true);
    }
  });

  it('leaves Home and the screens that fill themselves without one', () => {
    for (const path of ['/', '/signin', '/join', '/wisdom/map', '/peoples']) expect(hasSiteFooter(path), path).toBe(false);
  });
});
