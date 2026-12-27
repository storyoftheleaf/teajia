import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { BaliOrderTotals } from '../../components/shared/BaliOrderTotals';
import { useCheckoutHoldExpired } from '../../components/shared/useCheckoutHoldExpired';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { api, getTokenClaims, isTokenScopedToAccount } from '../../lib/api';
import { BALI_PICKUP_CASH, baliHoldTime, formatRupiah, type BaliOrder } from '../../lib/baliOrder';
import { baliReceipt } from '../../lib/baliReceipt';
import { goSendArea } from '../../lib/goSendAreas';
import { serverStampDate } from '../../lib/serverStamp';
import { useAppStore } from '../../lib/store';
import type { InvoiceWithItems } from '../types';
import { baliCash, baliQuote, baliRefund, baliTransfer, baliReply, baliSettled, goSendTracking, matchesBaliClaim } from './baliSale';
import { SheetSection } from './Sheet';
import { Figure } from './IndexRow';
import { invoiceStockPlacesKey } from './inventory/InvoiceStockPlaces';

type LocalOrder = InvoiceWithItems & { bali: BaliOrder };
type Save = (write: () => Promise<unknown>) => Promise<void>;

function Payment({ order, save, busy, cash }: { order: LocalOrder; save: Save; busy: boolean; cash: boolean }) {
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const reported = Boolean(order.payment && order.payment.claims_pending > 0);
  const account = useAppStore(s => s.activeAccountId);
  const reports = useQuery({
    queryKey: ['invoice-payments', order.id, account, getTokenClaims()?.sub],
    queryFn: () => api.invoices.getPayments(order.id),
    enabled: reported && isTokenScopedToAccount(account),
    retry: false,
  });
  const claim = reported && Array.isArray(reports.data)
    ? reports.data.find(row => row.invoice_id === order.id && row.status === 'claimed' && row.claimed_by === 'customer')
    : undefined;
  if (reported && !claim) return reports.isPending ? <p role="status">Checking the transfer report…</p> :
    <p role="alert">Couldn’t read the report. <Button variant="quiet" size="sm" onClick={() => void reports.refetch()}>Retry</Button></p>;

  const payment = () => cash ? baliCash(order, amount) : baliTransfer(order, amount, reference, claim);
  const ready = payment();
  const matches = !claim || matchesBaliClaim(order, claim);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const receipt = payment();
    if (!receipt) return;
    void save(() => receipt.kind === 'confirm'
      ? api.invoicePayments.confirm(receipt.id)
      : api.invoices.recordPayment(order.id, receipt.input));
  };

  return <form onSubmit={submit} className="space-y-2 border-t border-tea-border pt-3">
    {claim && <p className="break-words text-tea-text">
      {matches && claim.amount_original != null ? `Buyer reported ${formatRupiah(claim.amount_original)}. Check your bank before confirming.` : 'This report doesn’t match the full rupiah total.'}
      {claim.reference && <> Reference {claim.reference}</>}
    </p>}
    {matches && <div className="flex flex-wrap gap-2">
      <label className="min-w-0 flex-auto">{cash ? 'Cash received (IDR)' : 'Amount received (IDR)'}
        <input inputMode="numeric" autoComplete="off" className="checkout-input mt-1" value={amount}
          disabled={busy} onChange={event => setAmount(event.target.value)} aria-invalid={!!amount && !ready} />
      </label>
      {!claim && !cash && <label className="min-w-0 flex-auto">Reference (optional)
        <input className="checkout-input mt-1" maxLength={120} value={reference}
          disabled={busy} onChange={event => setReference(event.target.value)} />
      </label>}
    </div>}
    {amount && !ready && matches && <p role="alert">Enter the exact total received in whole rupiah.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      {claim && <Button type="button" variant="quiet" size="sm" disabled={busy}
        onClick={() => void save(() => api.invoicePayments.reject(claim.id))}>Reject report</Button>}
      {matches && <Button className="ml-auto" type="submit" disabled={busy || !ready}>
        {cash ? 'Record cash' : claim ? 'Confirm transfer' : 'Record transfer'}
      </Button>}
    </div>
  </form>;
}

function Refund({ order, save, busy }: { order: LocalOrder; save: Save; busy: boolean }) {
  const [amount, setAmount] = useState('');
  const paid = formatRupiah(order.bali.paid_idr);
  const input = baliRefund(order, amount);
  if (order.refund_required == null) return <p>Refresh the order to check the refund.</p>;
  if (!order.refund_required) return <p role="status">Full refund recorded · {paid}</p>;
  return <form className="space-y-2" onSubmit={event => {
    event.preventDefault();
    if (input) void save(() => api.invoices.recordRefund(order.id, input));
  }}>
    <p className="text-tea-text">Refund due · {paid}</p>
    <p>{order.payment_method === BALI_PICKUP_CASH ? 'Return the cash first.' : 'Return the full payment through your bank first.'} This only records the refund.</p>
    <label className="block">Amount returned (IDR)
      <input inputMode="numeric" autoComplete="off" className="checkout-input mt-1" value={amount}
        disabled={busy} onChange={event => setAmount(event.target.value)} aria-invalid={!!amount && !input} />
    </label>
    {amount && !input && <p role="alert">Enter the full amount returned in whole rupiah.</p>}
    <div className="flex justify-end"><Button type="submit" disabled={busy || !input}>Record full refund</Button></div>
  </form>;
}

/** Plain text for a manual trip. No customer-supplied address is treated as a URL or sent to a third party. */
function Destination({ order }: { order: LocalOrder }) {
  const { copy, copiedUrl, manualUrl } = useLinkCopy();
  const phone = order.customer_phone?.trim() || order.customer_whatsapp?.trim();
  const address = order.bali.method === 'gosend' ? order.delivery_address?.trim() : '';
  const details = [order.customer_name, phone, address].filter(Boolean).join('\n');
  const showDetails = details && details !== address && details !== phone;
  const copyButton = (label: string, text: string, iconOnly = false) => (
    <Button type="button" variant={iconOnly ? 'icon' : 'quiet'} size="sm" aria-label={label} title={label}
      onClick={() => void copy(text)} className="shrink-0 tap-target"
      icon={copiedUrl === text ? <Check aria-hidden /> : <Copy aria-hidden />}>
      {!iconOnly && (copiedUrl === text ? 'Copied' : label)}
    </Button>
  );
  return <>
    {address && <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 select-text whitespace-pre-line [overflow-wrap:anywhere] text-tea-text">{address}</span>
      {copyButton('Copy address or pin', address, true)}
    </div>}
    {(phone || showDetails) && <div className="flex flex-wrap items-center justify-between gap-x-2">
      {phone && <span className="flex min-w-0 items-center gap-1">
        <span className="num select-text [overflow-wrap:anywhere]">{phone}</span>
        {copyButton('Copy phone', phone, true)}
      </span>}
      {showDetails && copyButton('Copy details', details)}
    </div>}
    {manualUrl && <textarea readOnly aria-label="Details to copy" rows={3} className="checkout-input"
      onFocus={event => event.target.select()} value={manualUrl} />}
  </>;
}

/** The key on this panel is the invoice and its saved revision. A new trip starts with a blank fare. */
export function BaliOrderPanel({ order, onChanged, handoff }: {
  order: LocalOrder; onChanged: () => Promise<void>; handoff?: React.ReactNode;
}) {
  const { bali, deadlineMs, canPay, canPayCash } = baliReceipt(order);
  useCheckoutHoldExpired(bali.state === 'quoted' ? deadlineMs : NaN);
  const pickup = bali.method === 'pickup';
  const area = bali.method === 'gosend' ? goSendArea(order.shipping_destination) : undefined;
  const estimate = area?.estimateIdr;
  const [text, setText] = useState('');
  const [bankSelected, setBankSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  const queryClient = useQueryClient();
  const account = useAppStore(s => s.activeAccountId);
  const user = getTokenClaims()?.sub;
  const scoped = () => !!account && account === useAppStore.getState().activeAccountId && isTokenScopedToAccount(account, user);
  const { copy, copiedUrl, manualUrl, reset } = useLinkCopy();
  const deadline = serverStampDate(bali.deadline);
  const elapsed = bali.state === 'expired';
  const cancelled = bali.state === 'cancelled';
  const draft = order.status === 'Draft' && bali.state === 'requested';
  const quoted = order.status === 'Pending' && bali.state === 'quoted' && bali.total_idr != null;
  const unavailable = bali.state === 'unavailable';
  const quote = draft ? baliQuote(bali, text) : null;
  const settled = baliSettled(bali);
  const tracking = order.status === 'Filled' ? goSendTracking(order) : undefined;
  const reported = Boolean(order.payment && order.payment.claims_pending > 0);
  const collect = quoted && order.payment_status === 'unpaid' && bali.paid_idr === 0 && (!pickup || canPayCash);
  const cash = canPayCash && (!canPay || !bankSelected);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const save: Save = async write => {
    if (pending.current || reload || !scoped()) return;
    pending.current = true;
    setBusy(true);
    setError('');
    let saved = false;
    try {
      await write();
      saved = true;
    } catch (cause) {
      if (scoped()) setError(cause instanceof Error ? cause.message : 'Couldn’t save this order. Please retry.');
    }
    if (scoped()) {
      // A changed quote or a lost answer also needs a fresh read before another payment.
      for (const queryKey of [
        ['invoices-pending-summary'], ['invoices-claims-summary'], ['invoice-attribution', account, order.id],
        ['invoice-payments', order.id], ['send-record', 'invoice', order.id], ['sends'], ['products'],
        ['panel-invoice-counts'], ['panel-attention'], ['invoice-row', order.id],
        ['admin-inquiries', account], invoiceStockPlacesKey(order.id),
      ]) void queryClient.invalidateQueries({ queryKey });
      try { await onChanged(); }
      catch {
        setReload(true);
        setError(saved ? 'Saved. Refresh the order to continue.' : 'Refresh this order before trying again.');
      }
    }
    pending.current = false;
    setBusy(false);
  };

  const change = (action: 'unavailable' | 'pickup' | 'retry') =>
    save(() => api.invoices.update(order.id, { bali_action: action, expected_shipping_quote_revision: bali.revision }));

  const copyReply = async () => {
    if (!scoped() || pending.current) return;
    setError('');
    pending.current = true;
    setBusy(true);
    try {
      const link = canPay && !cash ? await api.invoices.mintPayLink(order.id) : null;
      if (!mounted.current || !scoped()) return;
      const message = baliReply(order, link?.url);
      if (message) await copy(message);
      else setError('Refresh the order to check the payment details.');
    } catch { setError('Couldn’t get the private payment link. Please retry.'); }
    finally { pending.current = false; setBusy(false); }
  };

  return <SheetSection label={pickup ? 'Pickup in Ubud' : area ? `GoSend · ${area.name}` : 'GoSend from Ubud'}
    trailing={settled && pickup && order.payment_method
      ? <span className="min-w-0 [overflow-wrap:anywhere] text-ui-13 text-tea-text-sec">{order.payment_method}</span>
      : !quoted && !settled && !cancelled && <Figure>Subtotal {formatRupiah(bali.subtotal_idr)}</Figure>}>
    <div className="min-w-0 space-y-3 text-ui-13 text-tea-text-sec">
      {cancelled && order.bali.paid_idr > 0 && <Refund order={order} save={save} busy={busy || reload} />}
      {cancelled && order.bali.paid_idr === 0 && <p>Order cancelled. Nothing to refund.</p>}
      {!cancelled && order.status !== 'Filled' && <Destination order={order} />}
      {draft && <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        if (quote) void save(() => api.invoices.update(order.id, quote));
      }}>
        {pickup ? <p>Free pickup by arrangement.</p> : <>
          <p>{area
            ? `Check${estimate == null ? ' availability' : ''} from Mario Antiques in Gojek. Book after payment.`
            : 'Check the fare in Gojek. Book only after payment.'}</p>
          <label className="block">GoSend fare (IDR)
            <input className="checkout-input mt-1" inputMode="numeric" autoComplete="off" value={text}
              disabled={busy || reload} aria-invalid={!!text && !quote} onChange={event => setText(event.target.value)} />
          </label>
          {text && !quote && <p role="alert">Enter a whole rupiah fare. Use 0 for free delivery.</p>}
        </>}
        <div aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-x-2">
          {estimate != null && !text && <>
            <span>Area estimate</span>
            <Button type="button" variant="secondary" size="sm" className="btn-words tap-target"
              disabled={busy || reload} onClick={() => setText(String(estimate))}>Use {formatRupiah(estimate)}</Button>
          </>}
          {quote && <>
            <span className="num">{pickup ? 'Pickup' : 'GoSend'} {formatRupiah(quote.bali_fare_idr)}</span>
            <strong className="num ml-auto text-ui-17 text-tea-text">Total {formatRupiah(quote.expected_total_idr)}</strong>
          </>}
        </div>
        <p>Accepting holds stock for 24 hours.</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!pickup && <Button type="button" size="sm" variant="quiet" disabled={busy || reload} onClick={() => void change('unavailable')}>GoSend unavailable</Button>}
          <Button type="submit" className="ml-auto" disabled={busy || reload || !quote}>{pickup ? 'Accept pickup' : 'Confirm fare & accept'}</Button>
        </div>
      </form>}
      {!reported && (elapsed || unavailable) && <>
        <p>{elapsed ? 'The 24-hour hold expired.' : 'No driver available.'} Nothing is due.</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" disabled={busy || reload} onClick={() => void change('pickup')}>{pickup ? 'Reopen pickup' : 'Switch to pickup'}</Button>
          {!pickup && <Button disabled={busy || reload} onClick={() => void change('retry')}>Check GoSend again</Button>}
        </div>
      </>}
      {(quoted || settled) && <BaliOrderTotals bali={bali} />}
      {tracking && <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 select-text [overflow-wrap:anywhere]">GoSend tracking · {tracking}</span>
        <Button variant="icon" size="sm" className="shrink-0 tap-target" aria-label="Copy tracking reference"
          icon={copiedUrl === tracking ? <Check aria-hidden /> : <Copy aria-hidden />} onClick={() => void copy(tracking)} />
      </div>}
      {elapsed && reported && <p>The stock hold ended. Check the reported payment before releasing the order.</p>}
      {quoted && deadline && <p>Stock held until <time className="inline-block" dateTime={deadline.toISOString()}>{baliHoldTime(deadline.toISOString())}</time>.</p>}
      {!reported && (unavailable || collect) && <div className="flex flex-wrap items-center justify-between gap-2">
        {canPayCash && canPay && <div role="group" aria-label="Payment method" className="flex flex-wrap gap-2">
          <Button type="button" variant="chip" className="tap-target" disabled={busy || reload} aria-pressed={cash}
            aria-label={BALI_PICKUP_CASH} icon={cash ? <Check aria-hidden /> : undefined}
            onClick={() => { reset(); setBankSelected(false); }}>Cash</Button>
          <Button type="button" variant="chip" className="tap-target" disabled={busy || reload} aria-pressed={!cash}
            icon={!cash ? <Check aria-hidden /> : undefined}
            onClick={() => { reset(); setBankSelected(true); }}>Bank transfer</Button>
        </div>}
        {unavailable || canPay || cash
          ? <Button variant="secondary" icon={copiedUrl ? <Check aria-hidden /> : <Copy aria-hidden />} disabled={busy || reload}
              onClick={() => void copyReply()}>{copiedUrl ? 'Reply copied' : 'Copy reply'}</Button>
          : <p>Add IDR transfer details or arrange payment directly with the buyer.</p>}
        {manualUrl && <textarea readOnly aria-label="Reply to copy" rows={4} className="checkout-input" onFocus={event => event.target.select()} value={manualUrl} />}
      </div>}
      {(collect || (reported && (quoted || elapsed))) && !reload &&
        <Payment key={cash ? 'cash' : 'transfer'} order={order} save={save} busy={busy} cash={cash} />}
      {handoff && <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{pickup ? order.payment_method === BALI_PICKUP_CASH ? 'Hand the tea to the buyer.' : 'Arrange a pickup time with the buyer.'
          : 'Book GoSend in Gojek, then hand the order to the driver.'}</span>
        {handoff}
      </div>}
      {error && <p role="alert" className="text-tea-text">{error}</p>}
      {reload && <Button variant="secondary" onClick={() => void onChanged().then(() => { setReload(false); setError(''); }).catch(() => setError('Couldn’t refresh the order. Please retry.'))}>Refresh order</Button>}
    </div>
  </SheetSection>;
}
