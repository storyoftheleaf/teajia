/**
 * The WhatsApp message a host sends a guest after saying yes or no to their
 * seat. The site never sends it: the host taps it open in WhatsApp. The link
 * to the guest's own page is whole (https://…), so it can be tapped in the
 * chat; a bare /m/… path cannot.
 */
export type GuestAnswer = 'confirmed' | 'denied';

export function guestWhatsAppUrl(options: {
  answer: GuestAnswer;
  phone: string | null | undefined;
  eventTitle: string;
  origin: string;
  magicToken?: string | null;
  message?: string | null;
}): string | null {
  const digits = (options.phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const link = options.magicToken ? `${options.origin.replace(/\/$/, '')}/m/${options.magicToken}` : '';
  const lines: string[] = [];
  if (options.answer === 'confirmed') {
    lines.push(`Your seat at ${options.eventTitle} is confirmed.`);
    if (link) lines.push(`Your page, with the way there: ${link}`);
  } else {
    lines.push(`Thank you for asking about ${options.eventTitle}. We couldn't fit you in this time.`);
    if (options.message?.trim()) lines.push(options.message.trim());
    if (link) lines.push(link);
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n\n'))}`;
}
