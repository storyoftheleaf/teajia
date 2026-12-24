import React, { useEffect, useRef, useState } from 'react';
import { api, ApiError, getTokenClaims, isTokenScopedToAccount } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { shippingNotificationMessage, type ShippingPaymentNotification } from '../../lib/shippingNotification';
import { Button } from '../../components/shared/Button';
import { readPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { enteredNumber } from '../productUpdatePayload';
import { isQuoteDraft, quoteAcceptance, type OrderFacts } from './orderRows';
import { usd } from './sendType';

type ShippingOrder = Pick<OrderFacts, 'id' | 'status' | 'source_inquiry_id' | 'shipping_cost_usd' |
  'shipping_destination' | 'delivery_address' | 'shipping_quote_status' | 'shipping_quote_revision' |
  'tracking_number' | 'computed_total' | 'quote_before_payment' | 'payment'>;

/** Save delivery separately from line-item edits and the payment ledger. */
export const OrderShipping: React.FC<{
  order: ShippingOrder;
  onChanged: () => Promise<void>;
  onAccept?: () => Promise<void>;
  focusQuote?: boolean;
}> = ({ order, onChanged, onAccept, focusQuote }) => {
  const [quoteEdit, setQuoteEdit] = useState<{ value: string; revision: number | undefined } | null>(null);
  const [destinationEdit, setDestinationEdit] = useState<string | null>(null);
  const [trackingEdit, setTrackingEdit] = useState<string | null>(null);
  const quoteDraft = isQuoteDraft(order);
  const review = quoteAcceptance(order);
  const ready = review !== null && quoteEdit === null;
  const savedAmount = quoteDraft ? review?.shipping : order.shipping_quote_status === 'requested' ? null : order.shipping_cost_usd;
  const quote = quoteEdit?.value ?? String(savedAmount ?? '');
  const destination = destinationEdit ?? order.shipping_destination ?? '';
  const tracking = trackingEdit ?? order.tracking_number ?? '';
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [notification, setNotification] = useState<ShippingPaymentNotification | null>(null);
  const [notificationUnavailable, setNotificationUnavailable] = useState(false);
  const pending = useRef(false);
  const quoteField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusQuote && quoteDraft) quoteField.current?.focus();
  }, [focusQuote, quoteDraft, order.id]);
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = getTokenClaims()?.sub ?? null;
  const closed = order.status === 'Void';
  const quoteLocked = closed || order.status === 'Filled';
  useEffect(() => {
    let current = true;
    setNotification(null);
    setNotificationUnavailable(false);
    if (order.source_inquiry_id && !quoteDraft && !closed && accountId && isTokenScopedToAccount(accountId)) {
      api.invoices.getShippingNotification(order.id).then(result => {
        if (current && useAppStore.getState().activeAccountId === accountId && isTokenScopedToAccount(accountId) && getTokenClaims()?.sub === userId) setNotification(result);
      }).catch(() => { if (current) setNotificationUnavailable(true); });
    }
    return () => { current = false; };
  }, [order.id, order.source_inquiry_id, quoteDraft, closed, accountId, userId]);
  const notificationMessage = shippingNotificationMessage(notification);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending.current || closed || ready || !accountId || !isTokenScopedToAccount(accountId)) return;
    setNotice('');
    const saveQuote = !quoteLocked && (quoteEdit !== null || order.shipping_quote_status === 'requested');
    const amount = enteredNumber(quote);
    if (saveQuote && !quote.trim()) {
      setError(quoteDraft ? 'Enter a shipping quote. Use 0 only for free delivery.' : 'Enter a shipping quote. Use 0 only for pickup or free delivery.');
      return;
    }
    if (saveQuote && (amount === null || amount < 0)) {
      setError('Shipping must be a valid amount of 0 or more.');
      return;
    }
    if (quoteDraft && !readPersonalTeaMoney(amount, 'USD')) {
      setError('Enter the shipping quote in dollars and cents.');
      return;
    }
    if (quoteDraft && quoteEdit?.revision === undefined) {
      setError('Reload orders to check the current shipping quote.');
      return;
    }
    pending.current = true;
    setSaving(true);
    setError(null);
    const stillCurrent = () => useAppStore.getState().activeAccountId === accountId && isTokenScopedToAccount(accountId) && getTokenClaims()?.sub === userId;
    try {
      const saved = await api.invoices.update(order.id, {
        ...(saveQuote && amount !== null ? { shipping_cost_usd: Math.round(amount * 100) / 100,
          ...(quoteDraft ? { expected_quote_draft: true } : {}),
          ...(quoteEdit?.revision !== undefined ? { expected_shipping_quote_revision: quoteEdit.revision } : {}),
        } : {}),
        ...(destinationEdit === null ? {} : { shipping_destination: destinationEdit.trim() || null }),
        ...(trackingEdit === null ? {} : { tracking_number: trackingEdit.trim() || null }),
      });
      if (!stillCurrent()) return;
      if (order.source_inquiry_id && !quoteDraft) {
        if (saved?.shipping_notification) setNotification(saved.shipping_notification);
        try {
          const latest = await api.invoices.getShippingNotification(order.id);
          if (stillCurrent()) { setNotification(latest); setNotificationUnavailable(false); }
        } catch { if (stillCurrent()) setNotificationUnavailable(true); }
      }
      if (!stillCurrent()) return;
      try {
        await onChanged();
        if (stillCurrent()) {
          setQuoteEdit(null);
          setDestinationEdit(null);
          setTrackingEdit(null);
          setNotice(order.source_inquiry_id ? '' : 'Shipping saved.');
        }
      } catch {
        if (stillCurrent()) setNotice(quoteDraft ? 'Shipping saved. Reload orders to review the total before accepting.' : 'Shipping saved, but the balance could not refresh. Reload orders before recording payment.');
      }
    } catch (failure) {
      if (!stillCurrent()) return;
      if (failure instanceof ApiError && failure.data?.code === 'shipping_quote_changed') {
        await onChanged().then(() => { if (stillCurrent()) setQuoteEdit(null); }).catch(() => undefined);
      }
      if (stillCurrent()) setError(failure instanceof Error ? failure.message : 'Could not save shipping. Please retry.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const accept = async () => {
    if (!ready || !onAccept || pending.current || !accountId || !isTokenScopedToAccount(accountId)) return;
    pending.current = true;
    setSaving(true);
    try { await onAccept(); } finally { pending.current = false; setSaving(false); }
  };

  if (closed) return <section aria-label="Shipping" className="min-w-0 text-ui-13 text-tea-text-sec">
    <h4 className={`${T.h3} text-tea-text mb-2`}>Shipping cancelled</h4>
    {order.delivery_address && <p className="break-words whitespace-pre-line">{order.delivery_address}</p>}
    {order.shipping_destination && <p className="break-words">{order.shipping_destination}</p>}
    {order.tracking_number && <p className="break-words">Tracking: {order.tracking_number}</p>}
  </section>;

  return (
    <section aria-label="Shipping" className="min-w-0">
      {!quoteDraft && order.shipping_quote_status === 'requested' && !order.source_inquiry_id && <p className="mb-3 text-ui-13 text-tea-text-sec">Tea is paid separately. Enter the agreed shipping quote; the buyer pays the remaining balance on their existing order page before dispatch.</p>}
      {!quoteDraft && order.source_inquiry_id && !quoteLocked && <p className="mb-3 text-ui-13 text-tea-text-sec">The buyer pays any remaining balance on their private order page. A new shipping charge may send a payment link by agreed WhatsApp or email.</p>}
      {(order.delivery_address || (quoteDraft && order.shipping_destination)) && <p className="mb-3 break-words whitespace-pre-line text-ui-13 text-tea-text-sec">{order.delivery_address || order.shipping_destination}</p>}
      <form onSubmit={save} noValidate className="space-y-3">
        <div>
          <label htmlFor="shipping-quote" className={`${T.label} block text-tea-text-sec mb-1`}>Shipping quote (USD)</label>
          <input ref={quoteField} id="shipping-quote" type="number" min="0" step="0.01" inputMode="decimal" value={quote} onChange={event => { setQuoteEdit({ value: event.target.value, revision: quoteEdit?.revision ?? order.shipping_quote_revision }); setNotice(''); setError(null); }} disabled={quoteLocked || saving} className="checkout-input" aria-describedby="shipping-help" />
          <p id="shipping-help" className="text-ui-12 text-tea-text-dim mt-1">
            {quoteLocked ? 'Shipping cost is fixed after shipment.' : quoteDraft ? 'Use 0 for free delivery.' : 'Use 0 for pickup or free delivery.'}
          </p>
        </div>
        {!quoteDraft && <div>
          <label htmlFor="shipping-destination" className={`${T.label} block text-tea-text-sec mb-1`}>Delivery destination</label>
          <textarea id="shipping-destination" rows={2} maxLength={500} value={destination} onChange={event => { setDestinationEdit(event.target.value); setNotice(''); }} disabled={closed || saving} placeholder="Address or pickup arrangement" className="checkout-input resize-y" />
        </div>}
        {!quoteDraft && <div>
          <label htmlFor="shipping-tracking" className={`${T.label} block text-tea-text-sec mb-1`}>Tracking number (optional)</label>
          <input id="shipping-tracking" type="text" maxLength={500} value={tracking} onChange={event => { setTrackingEdit(event.target.value); setNotice(''); }} disabled={closed || saving} className="checkout-input" />
        </div>}
        {error && <p role="alert" className="text-ui-13 text-tea-text">{error}</p>}
        {notificationMessage && <p role="status" className="text-ui-13 text-tea-text-sec">{notificationMessage}</p>}
        {notificationUnavailable && <p role="status" className="text-ui-13 text-tea-text-sec">The payment request status could not be checked. Reload this order before sending another message.</p>}
        {notice && <p role="status" className="text-ui-13 text-tea-text-sec">{notice}</p>}
        {!ready && <div className="flex flex-wrap items-center gap-2">
          {quoteDraft && <p className="min-w-0 flex-auto text-ui-13 text-tea-text-sec">Saving won’t hold stock, charge the buyer or send a message.</p>}
          <Button type="submit" className={quoteDraft ? 'ml-auto' : ''} disabled={saving}>{saving ? 'Saving…' : 'Save shipping'}</Button>
        </div>}
      </form>
      {ready && onAccept && <div className="mt-3 space-y-2 border-t border-tea-border pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="num text-ui-13 text-tea-text-sec">Shipping {usd(review.shipping)}</span>
          <strong className="num text-ui-17 text-tea-text">Total {usd(review.total)}</strong>
        </div>
        <p className="text-ui-13 text-tea-text-sec">
          Accepting holds stock for 24 hours. The buyer pays once on their private order page.
          {review.shipping === 0 && (order.payment?.outstanding_usd ?? review.total) > 0 &&
            ' Free shipping has no automatic reminder. Let the buyer know when payment is due.'}
        </p>
        <div className="flex justify-end">
          <Button type="button" disabled={saving} onClick={accept}>{saving ? 'Accepting…' : 'Accept order'}</Button>
        </div>
      </div>}
    </section>
  );
};
