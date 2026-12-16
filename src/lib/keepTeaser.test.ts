import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdKeepTeaser, keepTeaserFor } from './keepTeaser';

describe('what the sign-in page is headed by', () => {
  beforeEach(() => {
    const held = new Map<string, string>();
    vi.stubGlobal('window', { sessionStorage: { getItem: (key: string) => held.get(key) ?? null, setItem: (key: string, value: string) => { held.set(key, value); } } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('names the seat a guest is keeping, with no teas to list, only for the page they come back to', () => {
    holdKeepTeaser({ path: '/event/sunday-tea', from: '', teas: [], what: { seatAt: 'Sunday tea' } });
    expect(keepTeaserFor('/event/sunday-tea?keep=1')?.what).toEqual({ seatAt: 'Sunday tea' });
    expect(keepTeaserFor('/account')).toBeNull();
  });

  it('names the one tea from Keep on a tea', () => {
    holdKeepTeaser({ path: '/tea/winter-moon', from: '', teas: [{ name: 'Winter Moon' }], what: { tea: 'Winter Moon' } });
    expect(keepTeaserFor('/tea/winter-moon')?.teas).toEqual([{ name: 'Winter Moon' }]);
  });

  it('still shows nothing when there is neither a tea nor a seat', () => {
    holdKeepTeaser({ path: '/c/shelf', from: 'Adrian', teas: [] });
    expect(keepTeaserFor('/c/shelf')).toBeNull();
  });
});
