import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check } from 'lucide-react';
import { api } from '../../lib/api';
import { sendsApi } from '../../lib/sendsApi';
import { Button } from '../../components/shared/Button';
import { formatUsd } from '../../components/shared/paymentClaimDomain';
import type { SendSummary } from '../types';

/**
 * The one thing to do next with an invoice, on its card in Everything sent
 * (Adrian picked it from the UX preview, 2026-11-29). A buyer's "I've paid" is confirmed here in two taps (the
 * same question Your Table asks), a quiet invoice gets a reminder, and money
 * seen arriving is recorded without opening the order.
 */
export function reminderText(send: SendSummary, url: string): string {
  const name = (send.to ?? '').trim().split(/\s+/)[0];
  const total = send.total_usd != null ? ` (${formatUsd(send.total_usd)})` : '';
  return `${name ? `Hi ${name}, ` : ''}a gentle note about ${send.title}${total}. Here is the pay link again: ${url}`;
}

export const SendNextMove: React.FC<{ send: SendSummary }> = ({ send }) => {
  const queryClient = useQueryClient();
  const [asking, setAsking] = React.useState<'claim' | 'record' | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const claims = useQuery({
    queryKey: ['send-claims', send.id],
    enabled: send.payment_reported,
    queryFn: () => api.invoices.getPayments(send.id),
  });
  const claim = (claims.data ?? []).find(row => row.status === 'claimed') ?? null;
  // What is still owed, from the send record: the total after any discount,
  // less what is already paid. The card's own total is the whole bill.
  const record = useQuery({
    queryKey: ['send-record', send.kind, send.id],
    enabled: asking === 'record',
    queryFn: () => sendsApi.get(send.kind, send.id),
  });
  const money = record.data?.money ?? null;
  const owed = money ? Math.round((money.total_usd - money.paid_usd) * 100) / 100 : null;

  if (!send.live || send.kind !== 'invoice' || send.payment_status === 'paid') return null;

  const done = () => {
    setAsking(null);
    queryClient.invalidateQueries({ queryKey: ['sends'] });
    queryClient.invalidateQueries({ queryKey: ['send-claims', send.id] });
  };
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await work(); done(); } catch (err) { setError(err instanceof Error ? err.message : 'That did not go through.'); }
    setBusy(false);
  };
  const remind = async () => {
    const tab = window.open('', '_blank');
    try {
      const share = await api.invoices.mintPayLink(send.id);
      const digits = (share.customer_whatsapp ?? '').replace(/[^0-9]/g, '');
      const href = `https://wa.me/${digits}?text=${encodeURIComponent(reminderText(send, share.url))}`;
      if (tab) tab.location.href = href; else window.location.href = href;
    } catch (err) {
      tab?.close();
      setError(err instanceof Error ? err.message : 'The reminder could not be opened.');
    }
  };

  return (
    <div className="border-t border-tea-border px-5 py-3" data-testid="send-next-move">
      {send.payment_reported && asking !== 'record' ? (
        asking === 'claim' && claim ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-ui-14 text-tea-text">Has {formatUsd(claim.amount_usd)} arrived?</span>
            <Button variant="quiet" size="sm" onClick={() => setAsking(null)}>Not yet</Button>
            <Button size="sm" loading={busy} onClick={() => run(() => api.invoicePayments.confirm(claim.id))} icon={<Check size={15} />}>Yes, received</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-ui-14 text-tea-text">{send.to || 'They'} say{send.to ? 's' : ''} {claim ? formatUsd(claim.amount_usd) : 'the money'} is sent</span>
            <Button size="sm" disabled={!claim} onClick={() => setAsking('claim')}>Confirm received</Button>
          </div>
        )
      ) : asking === 'record' ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto text-ui-14 text-tea-text">
            {owed === null ? (record.isError ? 'The amount owed could not be read.' : 'Checking what is owed…') : `Record ${formatUsd(owed)} received?`}
          </span>
          <Button variant="quiet" size="sm" onClick={() => setAsking(null)}>Cancel</Button>
          <Button size="sm" loading={busy} disabled={owed === null || owed <= 0}
            onClick={() => owed !== null && run(() => api.invoices.recordPayment(send.id, { amount_usd: owed, request_id: crypto.randomUUID() }))} icon={<Check size={15} />}>Yes, paid</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto text-ui-13 text-tea-text-sec">{send.opened_times > 0 ? 'Opened, not paid yet' : 'Not opened yet'}</span>
          <Button variant="secondary" size="sm" onClick={remind} icon={<Bell size={15} />}>Remind</Button>
          {/* Part paid: the rest is recorded on the order, where the amount is typed. */}
          {send.payment_status !== 'partial' && (
            <Button variant="secondary" size="sm" onClick={() => setAsking('record')} icon={<Check size={15} />}>Paid</Button>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-ui-13 text-tea-text-sec">{error}</p>}
    </div>
  );
};
