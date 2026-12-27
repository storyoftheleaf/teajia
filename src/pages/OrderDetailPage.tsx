import { useEffect } from 'react';
import { PageBack } from '../components/shared/PageBack';
import { buildPublicProductHref } from '../lib/publicProductNavigation';
import { boughtTeaHref, useMyBoughtTeas } from '../lib/myBoughtTeas';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { firstTableOpen } from '../lib/firstTable';
import { formatRupiah } from '../lib/baliOrder';
import { refundProgress } from '../lib/orderTrackingDomain';
import { api, ApiError, getTokenClaims, hasToken } from '../lib/api';
import { useAppStore } from '../lib/store';
import { REVOCABLE_QUERY } from '../lib/revocableQuery';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useRates } from '../admin/hooks/useAdminData';
import { formatOrderAmount } from '../lib/orderMoney';
import { baliLinePrice } from '../lib/baliReceipt';
import { BaliOrderReceipt } from '../components/shared/BaliOrderReceipt';
import { invoiceSums } from '../components/profile/payInvoiceSums';
import { PayOrderAction } from '../components/shared/PayOrderAction';
import { ReportPaymentAction } from '../components/shared/ReportPaymentAction';
import { OrderJourneyStatus } from '../components/shared/OrderJourneyStatus';
import { resolveContactChannels } from '../lib/contact';
import { normalizeJourney, offersOrderPayment } from '../components/shared/orderJourneyDomain';
import { serverStampDate } from '../lib/serverStamp';
import { markOrderReceived } from '../lib/orderReceivedApi';
import { TeaLedgerRow } from '../components/shop/TeaLedger';
import { mediaUrl } from '../lib/mediaUrl';
import { WEIGH_UNDER_WORD } from '../components/shop/TeaWeighControl';
import { linkTeaInventoryItem } from '../components/shop/linkTeaItem';

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = serverStampDate(value);
  if (!date) return value;
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A tea the shop no longer has: ask the seller about it, or say it has gone when there is no way to ask. */
export function AskAboutTea({ ask }: { ask: ReturnType<typeof resolveContactChannels> }) {
  const quiet = 'tap-target text-ui-12 text-tea-text-sec underline mr-3';
  if (ask.whatsapp) return <a href={ask.whatsapp.href} target="_blank" rel="noreferrer" onClick={event => event.stopPropagation()} className={quiet} data-testid="ask-about-tea">Ask about this tea</a>;
  if (ask.email) return <a href={ask.email.href} onClick={event => event.stopPropagation()} className={quiet} data-testid="ask-about-tea">Ask about this tea</a>;
  return <span className="text-ui-12 text-tea-text-dim mr-3">Sold out</span>;
}

export default function OrderDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const authed = hasToken();
  const userId = useAppStore(state => state.activeUserId);

  useEffect(() => {
    if (!authed) {
      navigate(`/signin?returnTo=${encodeURIComponent(`/account/orders/${id}`)}`, { replace: true });
    }
  }, [authed, id, navigate]);

  if (!authed || !userId || getTokenClaims()?.sub !== userId) return null;
  return <BuyerOrderDetail key={JSON.stringify([id, userId])} id={id} userId={userId} />;
}

function BuyerOrderDetail({ id, userId }: { id: string; userId: string }) {
  const navigate = useNavigate();
  const { data: rates = [] } = useRates();
  const queryClient = useQueryClient();
  const orderKey = ['me', 'orders', id, userId];
  const isCurrentBuyer = () => getTokenClaims()?.sub === userId;

  const query = useQuery({
    queryKey: orderKey,
    queryFn: async () => {
      if (!isCurrentBuyer()) return null;
      try {
        return await api.me.order(id);
      } catch (error) {
        // An authoritative denial replaces the previously cached receipt.
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return null;
        throw error;
      }
    },
    enabled: Boolean(id),
    ...REVOCABLE_QUERY,
    retry: false,
  });

  const keep = useMutation({
    mutationFn: (lineId: string) => {
      if (!isCurrentBuyer()) throw new Error('Sign in again to add this tea.');
      return api.me.keepOrderLineInChest(id, lineId);
    },
    onSuccess: ({ item }, lineId) => {
      if (!isCurrentBuyer()) return;
      queryClient.setQueryData<typeof query.data>(orderKey, current => current && ({
        ...current,
        items: current.items.map(line => line.id === lineId ? { ...line, chest_item_id: item.id, can_keep: false } : line),
      }));
      void queryClient.invalidateQueries({ queryKey: ['cellar'] });
    },
    onSettled: () => {
      if (isCurrentBuyer()) void queryClient.invalidateQueries({ queryKey: orderKey });
    },
  });

  const arrived = useMutation({
    mutationFn: () => markOrderReceived(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['me', 'orders'] }); },
  });

  const order = query.data;
  const needsPrivateTea = Boolean(order?.shop_slug && order.items.some(item => item.product_id && item.available === false));
  const { byId: boughtTeas } = useMyBoughtTeas(needsPrivateTea);
  if (!isCurrentBuyer()) return null;

  const isMissing = order === null;
  const bali = order?.bali ?? order?.payment?.bali;
  const journey = normalizeJourney(order?.journey);
  const refundLabel = refundProgress(order, journey);
  const askChannel = (message: string) => resolveContactChannels({
    whatsappNumber: order?.contact.whatsapp, email: order?.contact.email, subject: `Question about order ${order?.invoice_number ?? ''}`, message,
  });
  const quoteBeforePayment = order?.quote_before_payment === true;
  const confirmedUsShipping = !bali && order?.shop_slug === 'teajia-bali' && order.shipping_quote_status === 'confirmed' && !quoteBeforePayment;
  const credit = confirmedUsShipping ? invoiceSums(order?.payment).credit_usd : undefined;
  const offersPayment = !bali && !quoteBeforePayment && offersOrderPayment(order?.status, journey, order?.payment);
  const arrivedButton = journey?.stage === 'sent' ? (
    <button type="button" className="btn-primary" data-testid="order-arrived" disabled={arrived.isPending} onClick={() => arrived.mutate()}>It arrived</button>
  ) : undefined;
  const arrivalError = journey?.stage === 'sent' && arrived.isError && <p role="status" className="text-ui-13 text-tea-text-sec">Could not save that. Please try again.</p>;

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-nav-gap-lg animate-[fadeIn_0.5s_ease-out]">
      <PageBack fallback="/account/orders" className="mb-4" />

      {query.isLoading && (
        <div className="space-y-4" role="status" aria-label="Loading order details">
          <div className="h-20 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
          <div className="h-40 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
          <div className="h-28 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
        </div>
      )}

      {(isMissing || query.isError) && !query.isLoading && (
        <div role={isMissing ? undefined : 'alert'} className="rounded border border-tea-border bg-tea-surface p-6 text-center">
          <p className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text mb-2`}>
            {isMissing ? 'Order not found' : 'We could not load this order.'}
          </p>
          <p className="text-ui-13 text-tea-text-sec mb-4">
            {isMissing ? 'This order may no longer be available.' : 'Please try again in a moment.'}
          </p>
          {!isMissing && (
            <button
              type="button"
              onClick={() => query.refetch()}
              className="btn-primary"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {order && !(bali && query.isError) && (
        <div className="space-y-8">
          <header>
            <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-gold mb-2`}>Order reference</p>
            {/* The raw invoice word used to sit beside the number here: Draft,
                Pending, Filled, Void. Those are Adrian's own filing, not an
                answer to "where is my tea", and the derived stage below says
                the same thing in words written for the person reading. */}
            <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>Order {order.invoice_number}</h1>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-ui-13 lining-nums">
              <div><dt className="text-tea-text-dim">Placed</dt><dd className="text-tea-text">{formatDate(order.created_at)}</dd></div>
              {order.payment_date && <div><dt className="text-tea-text-dim">Paid</dt><dd className="text-tea-text">{formatDate(order.payment_date)}</dd></div>}
              {order.fulfilled_at && <div><dt className="text-tea-text-dim">Sent</dt><dd className="text-tea-text">{formatDate(order.fulfilled_at)}</dd></div>}
            </dl>
          </header>

          <section aria-labelledby="order-items-heading">
            <h2 id="order-items-heading" className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text mb-3`}>Items</h2>
            {/* One line a tea, drawn as the shop draws it (Adrian, 2026-12-16):
                the year, the name over its kind and place, and what was
                bought with its price as plain words. The row opens the
                tea's shop page, which is how to buy it again. */}
            <div className="tea-plates flex flex-col" data-testid="order-items">
              {order.items.map(item => {
                const again = item.product_id && order.shop_slug && item.available ? buildPublicProductHref({ id: item.product_id }, order.shop_slug) : null;
                // An unlisted tea can still be read from this buyer's record for this shop.
                const bought = item.product_id && item.available === false ? boughtTeas.get(item.product_id) : null;
                const privateTea = bought && bought.shop_slug === order.shop_slug && bought.invoice_numbers.includes(order.invoice_number)
                  ? boughtTeaHref(bought) : null;
                const teaPage = again ?? privateTea;
                const amount = `${item.quantity}${item.quantity_unit === 'unit' ? (item.quantity === 1 ? ' piece' : ' pieces') : 'g'}`;
                const tea = linkTeaInventoryItem({ productId: item.product_id, name: item.name, type: item.type, year: item.year, originRegion: item.origin_region, originCountry: item.origin_country });
                const chest = !firstTableOpen() ? null : item.chest_item_id ? (
                  <Link to="/account/cellar" aria-label="In your Tea Chest" onClick={event => event.stopPropagation()} className={WEIGH_UNDER_WORD}>In chest</Link>
                ) : item.can_keep ? (
                  <button type="button" aria-label="Add to my Tea Chest" className={WEIGH_UNDER_WORD} disabled={keep.isPending}
                    onClick={event => { event.stopPropagation(); keep.mutate(item.id); }}>+ Tea Chest</button>
                ) : null;
                return (
                  <TeaLedgerRow
                    key={item.id}
                    item={tea}
                    showType={false}
                    photoLook="leaf"
                    photo={item.leaf_photo ? mediaUrl(item.leaf_photo) : null}
                    saved={false}
                    onOpen={teaPage ? () => navigate(teaPage, { state: privateTea ? { fromReceipt: true } : { backToBuyerOrder: true } }) : undefined}
                    openLabel={again ? `Buy ${item.name} again` : undefined}
                    trailing={
                      /* What was bought is a fact, not a choice: plain words, no box (Adrian, 2026-12-16). */
                      <div className="flex shrink-0 flex-col items-end gap-0.5 text-right lining-nums">
                        <span className="whitespace-nowrap text-ui-15 font-semibold text-tea-text">{bali ? baliLinePrice(item.line_total_usd, bali) : formatOrderAmount(item.line_total_usd, order.currency, rates)}</span>
                        <span className="whitespace-nowrap text-ui-12 text-tea-text-sec">{amount}</span>
                        {chest ?? (again ? <Link to={again} state={{ backToBuyerOrder: true }} onClick={event => event.stopPropagation()} className={WEIGH_UNDER_WORD}>Buy again</Link> : privateTea ? <span className={WEIGH_UNDER_WORD}>View tea</span> : null)}
                      </div>
                    }
                    below={<>
                      {/* A tea the shop no longer has is asked about instead. */}
                      {item.product_id && item.available === false && (
                        <AskAboutTea ask={askChannel(`Hello, I bought ${item.name} on order ${order.invoice_number}. Do you have more of it?`)} />
                      )}
                      {firstTableOpen() && keep.isError && keep.variables === item.id && (
                        <p role="status" className="text-ui-12 text-tea-text-sec">Could not add this tea. Please try again.</p>
                      )}
                    </>}
                  />
                );
              })}
            </div>
          </section>

          {bali ? (
            <BaliOrderReceipt order={{ bali, status: order.status, journey, payment: order.payment }}>
              {arrivedButton}
              {arrivalError}
            </BaliOrderReceipt>
          ) : (
          <section aria-label="Order totals" className="space-y-2 text-ui-14">
            <div className="flex justify-between gap-4 text-tea-text-sec"><span>{quoteBeforePayment ? 'Estimated subtotal' : 'Subtotal'}</span><span>{formatOrderAmount(order.subtotal_amount_usd, order.currency, rates)}</span></div>
            {!quoteBeforePayment && <>
              {order.shipping_quote_status === 'requested' ? <p className="text-ui-13 text-tea-text-sec">Shipping is quoted and charged separately later.</p> : <div data-testid="shipping-total" className="flex justify-between gap-4 text-tea-text-sec"><span>Shipping</span><span>{formatOrderAmount(order.shipping_amount_usd, order.currency, rates)}</span></div>}
              <div className="flex justify-between gap-4 border-t border-tea-border pt-3 text-tea-text font-semibold"><span>Total</span><span>{formatOrderAmount(order.total_amount_usd, order.currency, rates)}</span></div>
              {order.payment && credit != null && credit > 0 && <>
                <div className="flex justify-between gap-4 text-tea-text-sec"><span>Tea credit</span><span>{formatOrderAmount(credit, order.currency, rates)}</span></div>
                {order.payment.paid_usd > 0 && <div className="flex justify-between gap-4 text-tea-text-sec"><span>Paid</span><span>{formatOrderAmount(order.payment.paid_usd, order.currency, rates)}</span></div>}
                <div className="flex justify-between gap-4 text-tea-text font-semibold"><span>Balance</span><span>{formatOrderAmount(order.payment.outstanding_usd, order.currency, rates)}</span></div>
              </>}
            </>}
          </section>
          )}

          {/* Where it is going and the carrier's number, as the order status page says them. */}
          {((!bali && order.shipping_destination) || order.tracking_number) && (
            <section aria-label="Delivery" className="space-y-1" data-testid="order-delivery">
              {!bali && order.shipping_destination && <p className="text-ui-13 text-tea-text-sec break-words">Delivery: {order.shipping_destination}</p>}
              {order.tracking_number && <p className="text-ui-13 text-tea-text-sec break-words">Tracking: {order.tracking_number}</p>}
            </section>
          )}

          {/* No heading around this: the block renders nothing when there is no
              stage and no way to pay, and a standing heading would announce an
              absence the customer cannot act on. The payment controls sit inside
              the stage rather than beside it, so an order waiting for payment
              carries the way to pay directly under the line that says so. */}
          {refundLabel && <p role="status" className="text-ui-14 text-tea-text">{refundLabel}{bali ? bali.paid_idr > 0 && ` · ${formatRupiah(bali.paid_idr)}` : order.refund_required && ` · ${formatOrderAmount(order.refund_due_usd || 0, order.currency, rates)} remaining`}</p>}
          {/* The buyer's one word on a sent order, beside the state it answers. It leaves Coming up when they say so, or by itself two weeks after it was sent. */}
          {!bali && <OrderJourneyStatus journey={journey} aside={arrivedButton}>
            {arrivalError}
            {offersPayment && (
              <div className="space-y-4">
                <PayOrderAction payment={order.payment} reference={order.invoice_number}
                  reservationDeadline={confirmedUsShipping && order.status === 'Pending' ? order.payment?.payment_deadline : null} />
                {/* Signed in, so the report addresses the invoice directly rather
                    than a tracking token. Same absence rule as the button above it. */}
                <ReportPaymentAction
                  payment={order.payment}
                  source={{ kind: 'account', invoiceId: id }}
                  onReported={() => {
                    void queryClient.invalidateQueries({ queryKey: ['me', 'orders'] });
                  }}
                />
              </div>
            )}
          </OrderJourneyStatus>}

          {(order.contact.whatsapp || order.contact.email) && (() => {
            const ask = askChannel(bali?.state === 'unavailable'
              ? `Hello, can we arrange pickup in Ubud or try GoSend again later for order ${order.invoice_number}?`
              : `Hello, I have a question about order ${order.invoice_number}.`);
            const action = ask.whatsapp ? { href: ask.whatsapp.href, label: 'Ask about this order on WhatsApp', external: true }
              : ask.email ? { href: ask.email.href, label: 'Ask about this order by email', external: false } : null;
            if (!action) return null;
            if (bali) return (
              <a data-testid="order-contact-action" href={action.href} className="btn-quiet"
                {...(action.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                {bali.state === 'unavailable' ? 'Ask about pickup or another trip' : action.label}
              </a>
            );
            return (
              <section className="border-t border-tea-border pt-6">
                <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text mb-2`}>Questions about this order?</h2>
                <p className="text-ui-13 text-tea-text-sec mb-4">Contact the tea house for an update or inquiry.</p>
                <a data-testid="order-contact-action" href={action.href} className="btn-primary btn-words"
                  {...(action.external ? { target: '_blank', rel: 'noreferrer' } : {})}>{action.label}</a>
              </section>
            );
          })()}
        </div>
      )}
    </div>
  );
}
