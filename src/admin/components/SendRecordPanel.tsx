import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { sendsApi } from '../../lib/sendsApi';
import { parseLedgerTime, relativeTime } from '../../lib/incidentWords';
import { Eye, Heart, ShoppingBag } from 'lucide-react';
import { TeaCup } from '../../components/TeaCupIcon';
import { CAPS, MICRO, NOTE, Waits, usd } from './sendType';
import type { SendRecord } from '../types';

/**
 * What happened to an invoice or a collection link after it was sent (Adrian,
 * 2026-11-28: "Make sure all these invoices and sample sending things are
 * getting saved, monitored and recorded, they're great sources for data").
 *
 * The record is the worker's (worker/src/sendRecords.ts): when it was opened
 * and by whom, which teas were looked at, saved, tasted and ordered, and for
 * an invoice the discount and every payment. The shop's own looks never count
 * as the person's. The Teajia connector reads the same record (get_send).
 *
 * Used on the order panel, under each link a collection was sent by, and
 * inside the sheet on the Sales list (`plain`: the sheet is the frame).
 *
 * Set as the invoice reads: each tea in the display face with its amount
 * beside it and its price in figures, then the discount and the total, then
 * what the person did in the shop's italic.
 */
export const SendRecordPanel: React.FC<{
  kind: 'invoice' | 'collection'; id: string; className?: string; plain?: boolean; shippingQuoteRevision?: number; hideMoney?: boolean;
}> = ({ kind, id, className = '', plain, shippingQuoteRevision, hideMoney }) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['send-record', kind, id, ...(shippingQuoteRevision === undefined ? [] : [shippingQuoteRevision])],
    queryFn: () => sendsApi.get(kind, id),
    staleTime: 30_000,
  });
  if (isLoading) return <p className={`${NOTE} text-ui-13 ${className}`}>Reading what happened to it…</p>;
  // Anything but a record (an error page, an empty answer) reads as unreadable, never as a crash of the screen around it.
  if (isError || !data || !Array.isArray(data.teas) || !data.opens) return <p className={`${NOTE} text-ui-13 ${className}`}>What happened to it could not be read just now.</p>;
  return <SendRecordBody record={data} className={className} plain={plain} hideMoney={hideMoney} />;
};

function when(value: string | null | undefined): string {
  const at = parseLedgerTime(value);
  if (at === null) return '';
  return new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function names(list: string[]): string {
  return list.length <= 2 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** The opening line, in words: whether, how often, when first and last, and by whom. */
export function openedWords(record: Pick<SendRecord, 'opens'>): string {
  const o = record.opens;
  if (o.times === 0 && !o.first_at) {
    const before = o.counted_before?.times ?? 0;
    return before > 0
      ? `Not opened since recording began. The earlier count, your own looks included, was ${before}.`
      : 'Not opened yet.';
  }
  const times = o.times === 1 ? 'once' : `${o.times} times`;
  const by = o.signed_in.length ? ` by ${names(o.signed_in)}` : o.visitors > 1 ? ` from ${o.visitors} places` : '';
  const span = o.first_at && o.last_at && o.first_at !== o.last_at
    ? `, first ${when(o.first_at)}, last ${relativeTime(o.last_at)}`
    : o.first_at ? `, ${when(o.first_at)}` : '';
  return `Opened ${times}${by}${span}.`;
}

export const SendRecordBody: React.FC<{ record: SendRecord; className?: string; plain?: boolean; hideMoney?: boolean }> = ({ record, className = '', plain, hideMoney }) => {
  const money = hideMoney ? null : record.money;
  const above = record.teas.length > 0 || Boolean(money);
  return (
    <section aria-label="What happened to it" data-testid="send-record" className={`${plain ? '' : 'rounded-md border border-tea-border bg-tea-bg px-4 pb-4 md:px-5 md:pb-5'} ${className}`}>
      {record.teas.length > 0 && (
        <ul className={plain ? 'border-t border-tea-border' : ''}>
          {record.teas.map((tea, index) => {
            const marks: Array<{ icon: React.ReactNode; label: string }> = [];
            if (tea.times_opened) marks.push({ icon: <Eye size={12} aria-hidden />, label: `looked at ${tea.times_opened === 1 ? 'once' : `${tea.times_opened}×`}` });
            if (tea.saved_by.length) marks.push({ icon: <Heart size={12} aria-hidden />, label: `saved by ${names(tea.saved_by)}` });
            if (tea.tasted_by.length) marks.push({ icon: <TeaCup size={12} aria-hidden />, label: `tasted by ${names([...new Set(tea.tasted_by.map(t => t.name))])}` });
            if (record.kind === 'collection' && tea.ordered) marks.push({ icon: <ShoppingBag size={12} aria-hidden />, label: 'ordered' });
            return (
              <li key={`${tea.product_id ?? 'line'}-${index}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-tea-border py-2.5">
                <span className="min-w-0">
                  <span className="font-display text-ui-18 font-medium leading-tight text-tea-text">{tea.name}</span>
                  {tea.amount && <span className="num pl-2 text-ui-12 text-tea-text-dim">{tea.amount}</span>}
                </span>
                <span className={tea.price_usd ? 'num text-ui-12 font-medium tabular-nums text-tea-text' : `${NOTE} text-ui-13`}>
                  {tea.price_usd == null ? 'Shop price' : tea.price_usd === 0 ? 'Free' : usd(tea.price_usd)}
                </span>
                {marks.length > 0 && (
                  <span className="flex basis-full flex-wrap gap-x-4 gap-y-0.5 font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">
                    {marks.map(mark => (
                      <span key={mark.label} className="inline-flex items-center gap-1.5">
                        {mark.icon}{mark.label}
                      </span>
                    ))}
                  </span>
                )}
                {tea.said && (
                  <p className="basis-full whitespace-pre-line break-words pt-1 font-body text-ui-15 italic leading-relaxed text-tea-text" data-testid="send-tea-said">“{tea.said}”</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {money && (
        <div className="flex flex-col items-end gap-1 pt-3 text-right">
          {money.discount_usd > 0 && (
            <p className="num text-ui-12 text-tea-text-sec">Discount{money.discount_percent != null ? ` ${money.discount_percent}%` : ''}: {usd(money.discount_usd)} off {usd(money.subtotal_usd)}</p>
          )}
          {money.shipping_usd > 0 && <p className="num text-ui-12 text-tea-text-sec">Shipping {usd(money.shipping_usd)}</p>}
          <p className="flex flex-wrap items-baseline justify-end gap-x-3">
            <span className={`${CAPS} text-tea-text-sec`}>Total</span>
            <span className="num text-ui-20 font-medium tabular-nums text-tea-text">{usd(money.total_usd)}</span>
            {money.paid_usd > 0 && <span className={`${MICRO} text-tea-text-sec`}>paid {usd(money.paid_usd)}</span>}
            {money.claimed_usd > 0 && <Waits>{usd(money.claimed_usd)} reported, waiting for you</Waits>}
            {money.paid_usd === 0 && money.claimed_usd === 0 && (
              money.payment_status === 'paid' ? <span className={`${MICRO} text-tea-text-sec`}>paid</span> : <Waits>not paid yet</Waits>
            )}
          </p>
          {money.payments.map((p, index) => (
            <p key={index} className="num text-ui-12 text-tea-text-sec">
              {usd(p.amount_usd)} {p.status === 'confirmed' ? 'received' : p.status === 'rejected' ? 'turned down' : 'reported'}
              {p.by === 'customer' && p.status !== 'confirmed' ? ' by them' : ''}{p.method ? ` by ${p.method}` : ''}
              {p.claimed_at ? `, ${when(p.claimed_at)}` : ''}
            </p>
          ))}
        </div>
      )}

      <div className={above ? 'mt-6 border-t border-tea-border pt-4' : 'pt-4'}>
        <p className={`${CAPS} pb-1.5 text-tea-text-sec`}>What happened to it</p>
        <p className="font-body text-ui-13 italic leading-relaxed text-tea-text">{openedWords(record)}</p>
        {record.kind === 'invoice' && record.opens.by_you > 0 && (
          <p className="font-body text-ui-13 italic leading-relaxed text-tea-text-sec">
            You previewed it {record.opens.by_you === 1 ? 'once' : `${record.opens.by_you} times`}.
          </p>
        )}
        {record.received_at && (
          <p className="font-body text-ui-13 italic leading-relaxed text-tea-text">They said it arrived, {when(record.received_at)}.</p>
        )}
        {record.kept_by.length > 0 && (
          <p className="font-body text-ui-13 italic leading-relaxed text-tea-text-sec">
            {record.kind === 'invoice' ? 'Saved to the account of ' : 'Kept by '}{names(record.kept_by.map(k => k.name))}.
          </p>
        )}
      </div>

      {record.orders.length > 0 && (
        <div className="mt-5 space-y-1">
          <p className={`${CAPS} text-tea-text-sec`}>Ordered from it</p>
          {record.orders.map(order => (
            <p key={order.id} className="num text-ui-12 text-tea-text">
              {order.invoice_number ?? 'Order'} · {usd(order.total_usd)} · {order.payment_status === 'paid' ? 'paid' : 'not paid yet'}
              {order.created_at ? <span className="text-tea-text-sec"> · {when(order.created_at)}</span> : null}
            </p>
          ))}
        </div>
      )}
    </section>
  );
};
