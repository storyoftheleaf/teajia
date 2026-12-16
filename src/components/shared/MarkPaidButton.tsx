import React from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Check } from '@phosphor-icons/react/dist/csr/Check';
import { markInvoicePaid, markPayLinkInvoicePaid } from '../../lib/markPaidApi';
import { Button } from './Button';

/**
 * Mark paid: the seller's one tap that settles what an invoice still owes.
 * Every place a seller sees one of their own invoices uses this part (its
 * pay link, Everything sent, Your Table, Today), so the write is always the
 * same: `POST /api/invoices/:id/mark-paid`, or from the pay link its
 * `pay-access/mark-paid` twin. Any seller, on their own account.
 *
 * One request id per button, so a tap that timed out and is pressed again
 * cannot record the money twice.
 */
export interface MarkPaidButtonProps {
  /** The invoice, from Manage or Your Table. */
  invoiceId?: string;
  /** Or the pay link it is shown on: the person's page and the link's token. */
  payLink?: { slug: string; token: string };
  onPaid?: () => void;
  size?: 'sm' | 'md';
  variant?: 'primary' | 'secondary' | 'quiet';
  className?: string;
}

export const MarkPaidButton: React.FC<MarkPaidButtonProps> = ({
  invoiceId, payLink, onPaid, size = 'sm', variant = 'secondary', className = '',
}) => {
  // Optional, so a row drawn alone (a test, a static render) still draws.
  const queryClient = React.useContext(QueryClientContext);
  const requestId = React.useRef<string>(crypto.randomUUID());
  const [state, setState] = React.useState<'idle' | 'busy' | 'paid'>('idle');
  const [error, setError] = React.useState<string | null>(null);

  const markPaid = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (state !== 'idle') return;
    setState('busy');
    setError(null);
    try {
      if (payLink) await markPayLinkInvoicePaid(payLink.slug, payLink.token, requestId.current);
      else if (invoiceId) await markInvoicePaid(invoiceId, requestId.current);
      else throw new Error('No invoice to mark paid.');
      setState('paid');
      for (const key of [['sends'], ['orders'], ['panel-invoice-counts'], ['panel-attention'], ['attention'], ['invoices-pending-summary'], ['invoices-claims-summary'], ['invoice-payments', invoiceId], ['send-record', 'invoice', invoiceId], ['send-claims', invoiceId], ['pay-access']]) {
        void queryClient?.invalidateQueries({ queryKey: key });
      }
      onPaid?.();
    } catch (failure) {
      setState('idle');
      setError(failure instanceof Error && failure.message ? failure.message : 'That did not go through. Try again.');
    }
  };

  if (state === 'paid') {
    return (
      <span className={`inline-flex min-h-tap items-center gap-1.5 text-ui-13 text-tea-text ${className}`} data-testid="mark-paid-done">
        <Check size={14} weight="bold" className="text-tea-gold" aria-hidden="true" /> Paid
      </span>
    );
  }
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <Button
        variant={variant}
        size={size}
        loading={state === 'busy'}
        onClick={markPaid}
        icon={<Check size={15} />}
        data-testid="mark-paid"
      >
        Mark paid
      </Button>
      {error && <span role="alert" className="basis-full text-ui-12 text-tea-text-sec">{error}</span>}
    </span>
  );
};
