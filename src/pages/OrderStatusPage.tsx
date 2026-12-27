import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PageBack } from '../components/shared/PageBack';
import { buildPublicProductHref } from '../lib/publicProductNavigation';
import type { AgreedOrderItem } from '../lib/orderTrackingDomain';
import type { TrackedOrder } from '../lib/orderTrackingTypes';
import { sameCurrency } from '../lib/currency';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { stampDay } from '../lib/serverStamp';
import { api, hasToken } from '../lib/api';
import { authPagePath } from '../lib/authNavigation';
import { buildOrderMessage } from '../lib/whatsapp';
import { resolveContactChannels } from '../lib/contact';
import { useShopPrice } from '../components/shop/shopPrice';
import { useRates } from '../admin/hooks/useRates';
import { formatOrderAmount } from '../lib/orderMoney';
import { formatRupiah } from '../lib/baliOrder';
import { baliLinePrice } from '../lib/baliReceipt';
import { BaliOrderReceipt } from '../components/shared/BaliOrderReceipt';
import { invoiceSums } from '../components/profile/payInvoiceSums';
import { PayOrderAction } from '../components/shared/PayOrderAction';
import { ReportPaymentAction } from '../components/shared/ReportPaymentAction';
import { PayPalCheckout } from '../components/shared/PayPalCheckout';
import { PayPalSandboxCheckout } from '../components/shared/PayPalSandboxCheckout';
import { shouldOfferPaymentClaim } from '../components/shared/paymentClaimDomain';
import { OrderJourneyStatus } from '../components/shared/OrderJourneyStatus';
import { normalizeJourney, showsPaymentActions } from '../components/shared/orderJourneyDomain';
import { createAsyncResultGuard, loadTrackingRequest, trackingItemQuantity, orderDisplayItems, matchesOrderRequest, receiptItems, refundProgress } from '../lib/orderTrackingDomain';
import { TYPOGRAPHY_CLASSES } from '../designTokens';

function ReceiptItemName({ name, line }: { name: string; line?: AgreedOrderItem }) {
  // A null reorder path means the seller withdrew the listing. Older receipts omit the field.
  const path = line?.reorder_path === undefined
    ? line?.product_id && line.public_store_slug && line.quantity_unit === 'g'
      ? buildPublicProductHref({ id: line.product_id }, line.public_store_slug) : null
    : line.reorder_path;
  if (!path) {
    return <span className="min-w-0 flex-1 break-words">{name}</span>;
  }
  return (
    <Link
      to={path}
      state={line?.reorder_path ? { backToBuyerOrder: true } : { fromReceipt: true }}
      rel="noreferrer"
      referrerPolicy="no-referrer"
      className="tap-target min-w-0 flex-1 justify-start text-tea-gold underline"
    >
      <span className="min-w-0 break-words">{name}</span>
    </Link>
  );
}

const OrderStatusPage: React.FC = () => {
  const { ref: trackingToken } = useParams<{ ref: string }>();
  // A new private link cannot inherit the last receipt or its pending choice.
  return <TrackingPage key={trackingToken} trackingToken={trackingToken} />;
};

const TrackingPage: React.FC<{ trackingToken?: string }> = ({ trackingToken }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const invoiceId = searchParams.get('invoice') || undefined;

  const [inquiry, setInquiry] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [lookupToken, setLookupToken] = useState('');
  // Bumped when the customer reports a payment, so the page picks up the
  // pending-claim count the worker now holds rather than the one it loaded with.
  const [reloadKey, setReloadKey] = useState(0);
  const [failedChoice, setFailedChoice] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const claimOrder = async () => {
    if (!trackingToken || claiming) return;
    if (!hasToken()) {
      const back = new URLSearchParams({ ...(invoiceId ? { invoice: invoiceId } : {}), keep: '1' });
      navigate(authPagePath('signin', `/order/${encodeURIComponent(trackingToken)}?${back}`));
      return;
    }
    setClaiming(true); setClaimError(null);
    try { await api.inquiries.claim(trackingToken); navigate('/account/orders'); }
    catch (error) { setClaimError(error instanceof Error ? error.message : 'Could not add this order. Try again.'); }
    finally { setClaiming(false); }
  };

  // Back from signing in to keep this order: finish what the button began.
  const keepAsked = searchParams.get('keep') === '1';
  const keepStarted = useRef(false);
  useEffect(() => {
    if (!keepAsked || keepStarted.current || !hasToken()) return;
    keepStarted.current = true;
    void claimOrder();
  });

  // Above the loading early return, as every hook in this app must be. The
  // basket that produced this order was quoted in the reader's currency, so the
  // receipt for it has to be too: calling the raw dollar formatter here meant a
  // reader who checked out in Rupiah came back to a dollar total.
  const shopPrice = useShopPrice();
  const { data: rates = [] } = useRates();

  useEffect(() => {
    if (!trackingToken) {
      setInquiry(null);
      setNotFound(false);
      setUnavailable(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setUnavailable(false);
    setInquiry(null);
    const guard = createAsyncResultGuard();
    let latestRequest = 0;
    const refresh = async () => {
      const request = ++latestRequest;
      const result = await loadTrackingRequest(() => api.inquiries.getByTrackingToken(trackingToken, invoiceId));
      if (!guard.isCurrent() || request !== latestRequest) return;
      setInquiry(result.status === 'found' ? result.inquiry : null);
      setNotFound(result.status === 'missing');
      setUnavailable(result.status === 'unavailable');
      setLoading(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    void refresh();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      guard.cancel();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [trackingToken, invoiceId, reloadKey]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const next = lookupToken.trim();
    if (!next) return;
    setLookupToken('');
    if (next === trackingToken && !invoiceId) setReloadKey(key => key + 1);
    else navigate(`/order/${encodeURIComponent(next)}`);
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6 pt-6 pb-3 pb-nav-gap">
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="w-8 h-8 border-2 border-tea-gold border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  const agreedItems = orderDisplayItems(inquiry);
  const bali = inquiry?.order?.bali ?? inquiry?.payment?.bali;
  const quoteBeforePayment = inquiry?.order?.quote_before_payment === true;
  const confirmedUsShipping = inquiry?.order?.fulfillment_method === 'us_shipping' && inquiry.order.shipping_quote_status === 'confirmed' && !quoteBeforePayment;
  const credit = confirmedUsShipping ? invoiceSums(inquiry?.payment).credit_usd : undefined;
  const selectedInvoice = inquiry?.order?.invoice_id || inquiry?.invoice_id || undefined;
  const showingAgreedItems = inquiry?.order?.status !== 'Draft' && Array.isArray(inquiry?.invoice_items);
  const requested = showingAgreedItems ? orderDisplayItems({ items_json: inquiry?.items_json }) : [];
  const unchanged = showingAgreedItems && matchesOrderRequest(requested, agreedItems);
  const items = bali && !showingAgreedItems && inquiry?.invoice_items?.length
    ? receiptItems(agreedItems, inquiry.invoice_items)
    : unchanged ? requested : agreedItems;
  const choiceKey = selectedInvoice + ':' + bali?.revision;
  // The stage the worker derived from the order itself, replacing the four
  // fixed words this page used to read off a column Adrian sets by hand in a
  // different place from where he works the order.
  const derivedJourney = normalizeJourney(inquiry?.journey);
  const journey = inquiry?.order?.status === 'Draft' && !quoteBeforePayment
    ? { stage: 'received' as const, label: 'Request received', detail: inquiry.order.fulfillment_method === 'bali_pickup' ? 'Your request is saved. We’ll confirm your tea, then arrange the pickup with you.' : 'Your request is saved. We’ll confirm your tea first. Shipping is quoted and charged separately later.', at: null }
    : inquiry?.order?.shipping_status === 'shipped'
      ? { stage: 'sent' as const, label: 'Shipped', detail: derivedJourney?.detail ?? null, at: inquiry.order.shipped_at ?? derivedJourney?.at ?? null }
      : derivedJourney;
  const refundLabel = refundProgress(inquiry?.order, journey);
  // Two gates, and both must open. The balance rules from round two decide
  // whether there is anything to settle; the stage decides whether settling it
  // is still a thing this order can do at all.
  const reservationDeadline = confirmedUsShipping && !inquiry?.payment?.hold_expired && inquiry?.order?.status === 'Pending' && inquiry.payment && inquiry.payment.outstanding_usd > 0
    ? inquiry.payment?.payment_deadline ?? inquiry.order.order_payment_deadline
    : null;
  const offersPayment =
    !quoteBeforePayment && inquiry?.order?.status !== 'Draft' && inquiry?.order?.status !== 'Void' &&
    showsPaymentActions(journey, inquiry?.payment) &&
    Boolean(inquiry?.payment?.pay_url || shouldOfferPaymentClaim(inquiry?.payment) || reservationDeadline);
  const paymentDeadlineMs = inquiry?.order?.status === 'Void' || inquiry?.payment?.hold_expired
    ? 0
    : Date.parse(inquiry?.payment?.payment_deadline ?? reservationDeadline ?? '');
  const formatStoredUsd = (amount: number) => {
    if (!Number.isFinite(amount)) return '—';
    if (confirmedUsShipping && amount >= 0) return formatOrderAmount(amount, inquiry?.currency, rates);
    if (sameCurrency(inquiry?.currency, shopPrice.code) && (shopPrice.code !== 'USD' || Number.isInteger(amount))) return shopPrice.total(amount);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const confirmedShipping = confirmedUsShipping && showingAgreedItems && inquiry?.payment
    ? inquiry.order?.shipping_cost_usd : null;
  const orderContact = inquiry && trackingToken ? resolveContactChannels({
    whatsappNumber: inquiry.contact?.whatsapp,
    email: inquiry.contact?.email,
    subject: `Order ${inquiry.ref_number}`,
    message: bali ? `Hello, I have a question about order ${inquiry.ref_number}.` : buildOrderMessage({
      type: 'inquiry', ref: inquiry.ref_number,
      invoiceNumber: inquiry.order?.invoice_number || inquiry.invoice_number || undefined,
      trackingUrl: `${window.location.origin}/order/${encodeURIComponent(trackingToken)}`,
      customerLocation: inquiry.order?.shipping_destination || inquiry.shipping_destination || undefined,
      items: items.map(item => ({ name: item.name, variant: item.variant, quantity: item.packGrams ?? item.quantityGrams,
        packs: item.packs ?? 1, unit: item.category === 'tea' ? 'g' : ' pcs',
        price: formatStoredUsd(Number(item.totalPrice) / (item.packs ?? 1)), total: formatStoredUsd(Number(item.totalPrice)) })),
      subtotal: formatStoredUsd(items.reduce((sum, item) => sum + Number(item.totalPrice), 0)),
      shipping: confirmedShipping != null ? formatStoredUsd(confirmedShipping) : undefined,
      total: formatStoredUsd(showingAgreedItems ? Number(inquiry.payment?.total_usd ?? items.reduce((sum, item) => sum + Number(item.totalPrice), 0)) : Number(inquiry.total_estimate_usd)),
    }),
  }) : null;

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 pt-3 pb-3 pb-nav-gap space-y-2">
      {/* Back */}
      <PageBack fallback="/shop" />

      {!inquiry && <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>Track your order</h1>}

      {unavailable && (
        <div role="alert" className="bg-tea-surface border border-tea-border rounded-xl p-5">
          <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Order status is temporarily unavailable</h2>
          <p className={`${TYPOGRAPHY_CLASSES.body} text-tea-text-sec mt-2`}>
            We could not load your order. Keep this link and try again. You do not need to send another request.
          </p>
          <button type="button" onClick={() => setReloadKey(key => key + 1)} className="btn-primary tap-target mt-4">
            Try again
          </button>
        </div>
      )}

      {/* Not found */}
      {notFound && (
        <div className="bg-tea-surface border border-tea-border rounded-xl p-5">
          <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Order not found</h2>
          <p className="text-ui-12 text-tea-text-sec mt-1 leading-relaxed">
            We could not find a request for this code. Open the private order link from your saved request or message. If you already sent an order, ask us in that conversation before sending another.
          </p>
        </div>
      )}

      {/* Invoice block, §21 */}
      {inquiry && !notFound && !unavailable && (
        <div className="bg-tea-surface border border-tea-border rounded-xl p-4 md:p-5">
          <div className="flex items-baseline justify-between mb-1 flex-wrap gap-x-3 gap-y-1">
            <h1 className="h3 min-w-0 break-words">Order <span className="inline-block max-w-full">{inquiry.ref_number}</span></h1>
            {/* Placed, and only placed. The stage the order is at now is the
                journey block below, which is derived rather than typed. */}
            <div className="flex flex-wrap items-baseline gap-x-3 text-ui-12 text-tea-text-sec">
              <span>Placed{' '}
                {stampDay(inquiry.created_at)}</span>
              {(inquiry.order?.invoice_number || inquiry.invoice_number) &&
                <span className="min-w-0 break-words">Invoice {inquiry.order?.invoice_number || inquiry.invoice_number}</span>}
            </div>
          </div>

          {inquiry.invoices && inquiry.invoices.length > 1 && trackingToken && (
            <section aria-label="Invoices for this order" className="mb-4">
              <p className="text-ui-12 text-tea-text-sec mb-2">This order has {inquiry.invoices.length} invoices. Select one to see its items and balance.</p>
              <div className="flex flex-wrap gap-2">
                {inquiry.invoices.map((invoice: { invoice_id: string; invoice_number: string; status: string }) => {
                  const selected = invoice.invoice_id === (inquiry.order?.invoice_id || inquiry.invoice_id);
                  return <Link
                    key={invoice.invoice_id}
                    to={`/order/${encodeURIComponent(trackingToken)}?invoice=${encodeURIComponent(invoice.invoice_id)}`}
                    aria-current={selected ? 'page' : undefined}
                    className={`tap-target inline-flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-ui-13 text-tea-text ${selected ? 'border-tea-gold bg-tea-accent-sub' : 'border-tea-border hover:border-tea-gold'}`}
                  >
                    <span>{invoice.invoice_number}</span>
                    <span className="text-ui-12 text-tea-text-sec">{invoice.status}</span>
                  </Link>;
                })}
              </div>
            </section>
          )}

          {!bali && !quoteBeforePayment && inquiry.order?.status !== 'Void' && inquiry.order?.shipping_quote_status === 'requested' && !journey?.detail?.includes('Shipping is quoted and charged separately later.') && <p role="status" className="text-ui-13 text-tea-text-sec my-3">Shipping is quoted and charged separately later.</p>}
          {!bali && (inquiry.order?.shipping_destination || inquiry.shipping_destination) && <p className="text-ui-13 text-tea-text-sec break-words">Delivery: {inquiry.order?.shipping_destination || inquiry.shipping_destination}</p>}
          {(inquiry.order?.tracking_number || inquiry.tracking_number) && <p className="text-ui-13 text-tea-text-sec break-words">Tracking: {inquiry.order?.tracking_number || inquiry.tracking_number}</p>}

          {/* Line items */}
          <div className="mt-3 border-t border-tea-border">
            {items.map((item, index) => (
              <div
                key={item.lineKey || `${item.id}:${item.packGrams ?? item.quantityGrams}`}
                className="flex min-h-tap items-center justify-between text-ui-14 text-tea-text border-b border-tea-border last:border-0"
              >
                <ReceiptItemName name={item.name} line={showingAgreedItems ? inquiry.invoice_items?.[index] : undefined} />
                <span className="text-tea-text-sec text-ui-13 mx-3 font-mono tabular-nums whitespace-nowrap">
                  {trackingItemQuantity(item)}
                </span>
                <span className="font-mono tabular-nums text-right">
                  {bali ? baliLinePrice(item.totalPrice, bali) : formatStoredUsd(Number(item.totalPrice))}
                </span>
              </div>
            ))}
          </div>

          {/* Total */}
          {bali ? (
            <BaliOrderReceipt key={selectedInvoice + ':' + reloadKey}
              order={{ bali, status: inquiry.order?.status ?? 'Draft', journey: derivedJourney, payment: inquiry.payment }}
              tracking={trackingToken ? {
                token: trackingToken,
                failed: failedChoice === choiceKey,
                refresh: failed => {
                  setFailedChoice(failed ? choiceKey : null);
                  setReloadKey(k => k + 1);
                  void queryClient.invalidateQueries({ queryKey: ['me', 'orders'] });
                },
              } : undefined}
            />
          ) : <>
          <div className="flex justify-between items-baseline gap-3 pt-3 border-t border-tea-border">
            <span className={`${TYPOGRAPHY_CLASSES.label} text-tea-text`}>{showingAgreedItems ? 'Subtotal' : quoteBeforePayment ? 'Estimated subtotal' : 'Requested tea subtotal estimate'}</span>
            <span className="font-mono text-ui-17 text-tea-text tabular-nums">
              {formatStoredUsd(showingAgreedItems ? items.reduce((sum, item) => sum + item.totalPrice, 0) : inquiry.total_estimate_usd)}
            </span>
          </div>

          {inquiry.currency && inquiry.currency !== 'USD' && <p className="text-ui-12 text-tea-text-sec mt-2">
            Requested display currency: {inquiry.currency}
          </p>}

          {!quoteBeforePayment && inquiry.order && inquiry.payment && <dl className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-ui-13">
            {inquiry.order.status !== 'Draft' && inquiry.order.shipping_quote_status !== 'requested' && typeof inquiry.order.shipping_cost_usd === 'number' && Number.isFinite(inquiry.order.shipping_cost_usd) && <div className="flex w-full justify-between gap-4"><dt className="text-tea-text-sec">Delivery</dt><dd className="num text-tea-text">{formatStoredUsd(inquiry.order.shipping_cost_usd)}</dd></div>}
            <div className="flex w-full justify-between gap-4 text-ui-15"><dt className="text-tea-text">Invoice total</dt><dd className="num text-tea-text">{formatStoredUsd(Number(inquiry.payment.total_usd))}</dd></div>
            {credit != null && credit > 0 && <div className="flex w-full justify-between gap-4"><dt className="text-tea-text-sec">Tea credit</dt><dd className="num text-tea-text">{formatStoredUsd(credit)}</dd></div>}
            <div className="flex items-baseline flex-wrap gap-x-2"><dt className="text-tea-text-sec">Paid</dt><dd className="num text-tea-text">{formatStoredUsd(Number(inquiry.payment.paid_usd))}</dd></div>
            <div className="flex items-baseline flex-wrap gap-x-2"><dt className="text-tea-text-sec">Balance</dt><dd className="num text-tea-text">{formatStoredUsd(Number(inquiry.payment.outstanding_usd))}</dd></div>
          </dl>}

          {!quoteBeforePayment && trackingToken && inquiry.order && <PayPalSandboxCheckout
            key={`sandbox:${trackingToken}:${selectedInvoice}`}
            trackingToken={trackingToken}
            invoiceId={selectedInvoice}
            paymentDeadlineMs={paymentDeadlineMs}
            onConfirmed={() => setReloadKey(k => k + 1)}
          />}
          {!quoteBeforePayment && trackingToken && inquiry.order && <PayPalCheckout
            key={`live:${trackingToken}:${selectedInvoice}`}
            trackingToken={trackingToken}
            invoiceId={selectedInvoice}
            paymentDeadlineMs={paymentDeadlineMs}
            onConfirmed={() => setReloadKey(k => k + 1)}
          />}
          {(journey || offersPayment) && (
            <div className="mt-4 pt-3 border-t border-tea-border">
              <OrderJourneyStatus journey={journey}>
                {offersPayment && (
                  <div className="space-y-4">
                    <PayOrderAction payment={inquiry.payment} reference={inquiry.invoices && inquiry.invoices.length > 1 ? inquiry.order?.invoice_number || inquiry.invoice_number : inquiry.ref_number} trackingToken={trackingToken} reservationDeadline={reservationDeadline} />
                    {/* The quieter half: what a customer does after the transfer has
                        left their bank. Reached by a tracking token, never a login, so
                        it knocks on the public claim door. */}
                    {trackingToken && (
                      <ReportPaymentAction
                        payment={inquiry.payment}
                        key={selectedInvoice || trackingToken}
                        source={{ kind: 'tracking', trackingToken, invoiceId: selectedInvoice }}
                        onReported={() => setReloadKey(k => k + 1)}
                      />
                    )}
                  </div>
                )}
              </OrderJourneyStatus>
            </div>
          )}
          {!unchanged && requested.length > 0 && <div className="my-3 text-ui-12 text-tea-text-sec">
            <p>Original request</p>
            {requested.map((item, index) => <p key={index} className="mt-2">{item.name} · {trackingItemQuantity(item)} · {formatStoredUsd(item.totalPrice)}</p>)}
          </div>}
          </>}
          {refundLabel && <p role="status" className="mt-4 text-ui-14 text-tea-text">{refundLabel}{bali ? bali.paid_idr > 0 && ` · ${formatRupiah(bali.paid_idr)}` : Number(inquiry.order?.refund_due_usd) > 0 && ` · ${formatStoredUsd(Number(inquiry.order?.refund_due_usd))} remaining`}</p>}
          {(orderContact?.whatsapp || orderContact?.email) && <div className="mt-3 pt-2 border-t border-tea-border flex flex-wrap gap-x-4">
            {orderContact.whatsapp && <a className="checkout-tracking-link" href={orderContact.whatsapp.href} target="_blank" rel="noopener noreferrer">Discuss this order on WhatsApp</a>}
            {orderContact.email && <a className="checkout-tracking-link" href={orderContact.email.href}>Email about this order</a>}
          </div>}

          <div className="mt-1">
            <button type="button" disabled={claiming} onClick={() => { void claimOrder(); }} className="tap-target text-ui-13 text-tea-text-sec hover:text-tea-text disabled:opacity-50">{claiming ? 'Adding…' : hasToken() ? 'Add to my order history' : 'Sign in to keep this order'}</button>
            {claimError && <p role="alert" className="text-ui-13 text-tea-text mt-2">{claimError}</p>}
          </div>
        </div>
      )}

      <form onSubmit={handleLookup} className="space-y-2 pt-2">
        <label htmlFor="order-ref" className="block text-ui-13 text-tea-text-sec">
          {inquiry ? 'Look up another order' : 'Private tracking code'}
        </label>
        <div className="flex gap-2">
          <input
            id="order-ref"
            type="text"
            value={lookupToken}
            onChange={e => setLookupToken(e.target.value)}
            placeholder={inquiry ? 'Private code' : 'Enter code'}
            className="checkout-input"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          <button type="submit" className={`${bali ? 'btn-secondary' : 'btn-primary'} shrink-0 whitespace-nowrap [--btn-face:var(--btn-box)]`}>
            Look up
          </button>
        </div>
      </form>
    </div>
  );
};

export default OrderStatusPage;
