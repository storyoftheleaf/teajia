import { describe, expect, it } from 'vitest';
import { CONTACT_UNAVAILABLE, resolveContactChannels } from './contact';

describe('resolveContactChannels', () => {
  it('builds configured WhatsApp and addressed email handoffs', () => {
    const result = resolveContactChannels({ whatsappNumber: '+62 812 3456 7890', email: 'tea@example.com', subject: 'Yancha', message: 'Interested in Yancha' });
    expect(result.whatsapp?.href).toContain('wa.me/6281234567890');
    expect(result.email?.href).toBe('mailto:tea@example.com?subject=Yancha&body=Interested%20in%20Yancha');
    expect(result.unavailable).toBe(false);
  });

  it('marks an account without a usable channel unavailable', () => {
    expect(resolveContactChannels({ message: 'hello' }).unavailable).toBe(true);
    expect(CONTACT_UNAVAILABLE).toMatch(/not configured/i);
  });
});

describe('a Contact link that says what it is about', () => {
  it('carries the words in the address and reads them back', async () => {
    const { contactPath, contactAbout } = await import('./contact');
    const path = contactPath("Yan Jinwen's classes");
    expect(path).toBe("/contact?about=Yan%20Jinwen's%20classes");
    expect(contactAbout(path.slice(path.indexOf('?')))).toBe("Yan Jinwen's classes");
  });

  it('is the plain Contact page with nothing to carry, and keeps the words short', async () => {
    const { contactPath, contactAbout } = await import('./contact');
    expect(contactPath('  ')).toBe('/contact');
    expect(contactAbout('')).toBeNull();
    expect(contactAbout(`?about=${'a'.repeat(200)}`)).toHaveLength(80);
  });

  it('never starts a note to Teajia about a seat: that is the host\'s to give', async () => {
    const { contactAbout } = await import('./contact');
    expect(contactAbout('?about=a%20seat%20at%20a%20table')).toBeNull();
    expect(contactAbout('?about=Seats%20on%20Friday')).toBeNull();
  });
});
