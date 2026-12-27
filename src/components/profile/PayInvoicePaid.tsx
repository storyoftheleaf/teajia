import React from 'react';
import { Check } from 'lucide-react';
import { api } from '../../lib/api';
import { Button } from '../shared/Button';

/**
 * "I've paid" on the pay link itself (Adrian picked it from the UX preview,
 * 2026-11-29). One tap, no
 * account, no form: the buyer has just come back from their bank app and says
 * so, and the seller sees "Payment reported, check it" on the Sales list. It
 * is a report, never a confirmation: the words never say the money arrived.
 */
export const PayInvoicePaid: React.FC<{
  slug: string; token: string; seller: string; amountLabel: string | null;
  /** The buyer already said so and the seller has not answered: the page waits, and does not ask again. */
  pending?: boolean;
  bali?: import('../../lib/baliOrder').BaliOrder;
}> = ({ slug, token, seller, amountLabel, bali, pending = false }) => {
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const send = async () => {
    setState('sending');
    try {
      await api.people.reportPaidFromLink(slug, token, bali);
      setState('sent');
    } catch {
      setState('error');
    }
  };
  if (pending && state !== 'sent') {
    return (
      <div role="status" className="mt-4 flex items-start gap-3 rounded-md border border-tea-border bg-tea-elevated px-4 py-4" data-testid="pay-paid-waiting">
        <Check size={18} aria-hidden className="mt-0.5 flex-shrink-0 text-tea-gold" />
        <p className="text-ui-14 text-tea-text">You said you paid. Waiting for {seller} to confirm.</p>
      </div>
    );
  }
  if (state === 'sent') {
    return (
      <div role="status" className="mt-4 flex items-start gap-3 rounded-md border border-tea-border bg-tea-elevated px-4 py-4" data-testid="pay-paid-sent">
        <Check size={18} aria-hidden className="mt-0.5 flex-shrink-0 text-tea-gold" />
        <p className="text-ui-14 text-tea-text">
          Thank you. {seller} will check it has arrived and write to you.
        </p>
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-md border border-tea-border bg-tea-surface px-4 py-4" data-testid="pay-paid">
      <p className="text-ui-14 text-tea-text-sec">Sent it? Let {seller} know in one tap.</p>
      <Button className="mt-3 btn-words" fullWidth loading={state === 'sending'} onClick={send} data-testid="pay-paid-button">
        I've paid{amountLabel ? ` ${amountLabel}` : ''}
      </Button>
      {state === 'error' && <p role="alert" className="mt-2 text-ui-13 text-tea-text-sec">That did not reach {seller}. Try again, or tell them on WhatsApp.</p>}
    </div>
  );
};
