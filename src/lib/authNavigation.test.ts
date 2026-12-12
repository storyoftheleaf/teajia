import { describe, expect, it } from 'vitest';
import { authPagePath, authReturnTo, safeAuthReturnTo, tastingReturnPath } from './authNavigation';

describe('one authentication destination policy', () => {
  it('defaults to Your Table and preserves an explicit journey including query and anchor', () => {
    expect(authReturnTo()).toBe('/account');
    expect(authReturnTo('/read?view=books#tea')).toBe('/read?view=books#tea');
    expect(authReturnTo('/read?q=oolong%20tea')).toBe('/read?q=oolong%20tea');
    expect(authReturnTo(undefined, '/admin/orders?status=paid#invoice')).toBe('/admin/orders?status=paid#invoice');
  });
  it.each(['https://other.test', '//other.test', '/\\other.test', '/%5cother.test', '/signin', '/signin?returnTo=/read', '/signup', '/reset-password?token=x', '/read\n'])('rejects unsafe or looping return %j', path => {
    expect(safeAuthReturnTo(path)).toBeUndefined();
    expect(authReturnTo(path)).toBe('/account');
  });
  it('carries the same return between both authentication pages', () => {
    const destination = '/events/tea?rsvp=1#details';
    for (const mode of ['signin', 'signup'] as const) {
      expect(new URL(authPagePath(mode, destination), 'https://teajia.com').searchParams.get('returnTo')).toBe(destination);
    }
    expect(authPagePath('signin')).toBe('/signin');
  });
});

describe('joining from Add your tasting', () => {
  it('comes back to the tea with the tasting asked for, keeping the store', () => {
    const back = tastingReturnPath('/shop/product/tea-a', '?store=bali');
    expect(back).toBe('/shop/product/tea-a?store=bali&taste=1');
    expect(authReturnTo(back)).toBe(back);
    const through = new URL(authPagePath('signin', back), 'https://teajia.com').searchParams.get('returnTo');
    expect(through).toBe(back);
  });
  it('does not repeat the marker', () => {
    expect(tastingReturnPath('/shop/product/x', '?taste=1')).toBe('/shop/product/x?taste=1');
  });
});

describe('guestSignInPath', () => {
  it('opens sign-in on the emailed code and keeps the way back', async () => {
    const { guestSignInPath } = await import('./authNavigation');
    const url = new URL(guestSignInPath('/event/x?rsvp=1'), 'https://teajia.com');
    expect(url.pathname).toBe('/signin');
    expect(url.searchParams.get('method')).toBe('code');
    expect(url.searchParams.get('returnTo')).toBe('/event/x?rsvp=1');
  });
  it('drops an unsafe way back but still asks for the code', async () => {
    const { guestSignInPath } = await import('./authNavigation');
    expect(guestSignInPath('//evil.com')).toBe('/signin?method=code');
  });
});
