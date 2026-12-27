import { buildWhatsAppUrl } from './whatsapp';

export const CONTACT_UNAVAILABLE = 'Contact options are not configured for this store yet.';

export function resolveContactChannels(input: {
  whatsappNumber?: string | null;
  email?: string | null;
  subject?: string;
  message: string;
}) {
  const digits = (input.whatsappNumber || '').replace(/\D/g, '');
  const email = (input.email || '').trim();
  return {
    whatsapp: digits.length >= 7 ? { href: buildWhatsAppUrl(input.whatsappNumber || '', input.message) } : null,
    email: email.includes('@') ? {
      // A buyer types this address, so nothing in it may add a recipient ("?bcc=…").
      href: `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(input.subject || 'Teajia inquiry')}&body=${encodeURIComponent(input.message)}`,
    } : null,
    unavailable: digits.length < 7 && !email.includes('@'),
  };
}

/**
 * The Contact page, carrying what the person is writing about ("classes with
 * Yan Jinwen"). The page puts those words into WhatsApp, the email subject
 * and the note, so nobody has to say twice why they came. Writing to Teajia
 * is about the site and its services; a seat at a table is its host's to
 * give, on the table's own invitation (Adrian, 2026-12-16), so no link here
 * is about a seat and `contactAbout` drops one that says so.
 */
export function contactPath(about?: string): string {
  const words = (about ?? '').trim();
  return words ? `/contact?about=${encodeURIComponent(words)}` : '/contact';
}

/** What a Contact address says the person is writing about, as plain short words, or null. */
export function contactAbout(search: string): string | null {
  const words = (new URLSearchParams(search).get('about') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  // An older link that asked Teajia for a seat opens the plain page.
  return words && !/\bseats?\b/i.test(words) ? words : null;
}
