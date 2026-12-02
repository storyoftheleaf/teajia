import { describe, expect, it } from 'vitest';
import { guestWhatsAppUrl } from '../src/guestWhatsApp';

const text = (url: string | null) => decodeURIComponent(new URL(url as string).searchParams.get('text') ?? '');

describe('guestWhatsAppUrl', () => {
  it('gives a confirmed guest a whole, tappable link to their page', () => {
    const url = guestWhatsAppUrl({ answer: 'confirmed', phone: '+62 812-3456', eventTitle: 'New teas', origin: 'https://www.teajia.com/', magicToken: 'abc' });
    expect(url?.startsWith('https://wa.me/628123456?')).toBe(true);
    expect(text(url)).toContain('https://www.teajia.com/m/abc');
  });

  it('carries the host\'s own words to a guest said no to', () => {
    const url = guestWhatsAppUrl({ answer: 'denied', phone: '+1 555', eventTitle: 'New teas', origin: 'https://www.teajia.com', magicToken: null, message: 'Next time, I hope.' });
    expect(text(url)).toContain("couldn't fit you in");
    expect(text(url)).toContain('Next time, I hope.');
    expect(text(url)).not.toContain('/m/');
  });

  it('has nothing to open without a number', () => {
    expect(guestWhatsAppUrl({ answer: 'confirmed', phone: null, eventTitle: 'x', origin: 'https://www.teajia.com' })).toBeNull();
  });
});
