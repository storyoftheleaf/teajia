// Writing back to whoever placed an order: WhatsApp when they left a number,
// their email when they chose email instead. Every website order carries one of
// the two (Adrian, 2026-12-25). The link only opens the message; the seller sends it.
import { WhatsappLogo } from '@phosphor-icons/react/dist/csr/WhatsappLogo';
import { EnvelopeSimple } from '@phosphor-icons/react/dist/csr/EnvelopeSimple';
import { resolveContactChannels } from '../../lib/contact';

export function WriteToBuyer({ name, whatsapp, email, orderRef }: {
  /** The buyer's first name, as the message and the link say it. */
  name: string;
  whatsapp?: string | null;
  email?: string | null;
  /** The order's number, for the subject of an email. */
  orderRef?: string | null;
}) {
  const channels = resolveContactChannels({
    whatsappNumber: whatsapp, email, message: `Hi ${name}, `,
    subject: orderRef ? `Your order ${orderRef}` : 'Your order',
  });
  if (channels.whatsapp) return (
    <a className="btn-quiet" href={channels.whatsapp.href} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={16} weight="light" />Message {name}</a>
  );
  if (channels.email) return (
    <a className="btn-quiet" href={channels.email.href} title={email ?? undefined}><EnvelopeSimple size={16} weight="light" />Email {name}</a>
  );
  return null;
}
