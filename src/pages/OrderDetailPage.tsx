import React, { useEffect } from 'react';
import { buildPublicProductHref } from '../lib/publicProductNavigation';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { firstTableOpen } from '../lib/firstTable';
import { refundProgress } from '../lib/orderTrackingDomain';
import { api, ApiError, getTokenClaims, hasToken } from '../lib/api';
import { useAppStore } from '../lib/store';
import { REVOCABLE_QUERY } from '../lib/revocableQuery';
import { Icons } from '../components/Icons';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useRates } from '../admin/hooks/useAdminData';
import { formatOrderAmount } from '../lib/orderMoney';
import { PayOrderAction } from '../components/shared/PayOrderAction';
import { ReportPaymentAction } from '../components/shared/ReportPaymentAction';
import { OrderJourneyStatus } from '../components/shared/OrderJourneyStatus';
import { normalizeJourney, offersOrderPayment } from '../components/shared/orderJourneyDomain';

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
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

  const order = query.data;
  const isMissing = order === null;
  const journey = normalizeJourney(order?.journey);
  const offersPayment = offersOrderPayment(order?.status, journey, order?.payment);

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-8 pb-nav-gap-lg animate-[fadeIn_0.5s_ease-out]">
      <button
        type="button"
        onClick={() => navigate('/account/orders')}
        className="tap-target flex items-center gap-2 text-tea-text-sec hover:text-tea-text transition-colors mb-8"
        aria-label="Back"
      >
        <Icons.Back className="w-4 h-4" aria-hidden="true" />
        <span className="text-ui-12 uppercase tracking-[0.15em]">Back</span>
      </button>

      {query.isLoading && (
        <div className="space-y-4" aria-label="Loading order details">
          <div className="h-20 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
          <div className="h-40 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
          <div className="h-28 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
        </div>
      )}

      {(isMissing || query.isError) && !query.isLoading && (
        <div role={isMissing ? undefined : 'alert'} className="rounded border border-tea-border bg-tea-surface p-6 text-center">
          <p className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text mb-2`}>
            {isMissing ? 'Order not found' : (query.error as Error).message || 'We could not load this order.'}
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

      {order && (
        <div className="space-y-8">
          <header>
            <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-gold mb-2`}>Order reference</p>
            {/* The raw invoice word used to sit beside the number here: Draft,
                Pending, Filled, Void. Those are Adrian's own filing, not an
                answer to "where is my tea", and the derived stage below says
                the same thing in words written for the person reading. */}
            <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>Order {order.invoice_number}</h1>
            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2 text-ui-13">
              <div><dt className="text-tea-text-dim">Placed</dt><dd className="text-tea-text">{formatDate(order.created_at)}</dd></div>
              {order.payment_date && <div><dt className="text-tea-text-dim">Paid</dt><dd className="text-tea-text">{formatDate(order.payment_date)}</dd></div>}
              {order.fulfilled_at && <div><dt className="text-tea-text-dim">Fulfilled</dt><dd className="text-tea-text">{formatDate(order.fulfilled_at)}</dd></div>}
            </dl>
          </header>

          <section aria-labelledby="order-items-heading">
            <h2 id="order-items-heading" className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text mb-3`}>Items</h2>
            <ul className="divide-y divide-tea-border border-y border-tea-border">
              {order.items.map(item => (
                <li key={item.id} className="py-4 grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <div className="min-w-0">
                    <p className="text-ui-14 text-tea-text break-words">{item.name}</p>
                    <p className="text-ui-12 text-tea-text-sec mt-1">
                      {item.quantity}{item.quantity_unit === 'unit' ? ' pieces' : 'g'} × {formatOrderAmount(item.unit_price_usd, order.currency, rates)}
                    </p>
                    {/* Buy again opens the tea's own shop page (home board, shop-4). */}
                    {item.product_id && (
                      <Link to={buildPublicProductHref({ id: item.product_id }, order.shop_slug)} state={{ fromReceipt: true }} className="tap-target text-ui-12 text-tea-text-sec underline mr-3">Buy again</Link>
                    )}
                    {firstTableOpen() && (item.chest_item_id ? (
                      <Link to="/account/cellar" className="tap-target text-ui-12 text-tea-text-sec underline">In your Tea Chest</Link>
                    ) : item.can_keep ? (
                      <button type="button" className="btn-quiet btn-sm tap-target" disabled={keep.isPending}
                        onClick={() => keep.mutate(item.id)}>Add to my Tea Chest</button>
                    ) : null)}
                    {firstTableOpen() && keep.isError && keep.variables === item.id && (
                      <p role="status" className="text-ui-12 text-tea-text-sec">Could not add this tea. Please try again.</p>
                    )}
                  </div>
                  <p className="text-ui-14 text-tea-text font-medium whitespace-nowrap">{formatOrderAmount(item.line_total_usd, order.currency, rates)}</p>
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="Order totals" className="space-y-2 text-ui-14">
            <div className="flex justify-between gap-4 text-tea-text-sec"><span>Subtotal</span><span>{formatOrderAmount(order.subtotal_amount_usd, order.currency, rates)}</span></div>
            {order.shipping_quote_status === 'requested' ? <p className="text-ui-13 text-tea-text-sec">Shipping is quoted and charged separately later.</p> : <div data-testid="shipping-total" className="flex justify-between gap-4 text-tea-text-sec"><span>Shipping</span><span>{formatOrderAmount(order.shipping_amount_usd, order.currency, rates)}</span></div>}
            <div className="flex justify-between gap-4 border-t border-tea-border pt-3 text-tea-text font-semibold"><span>Total</span><span>{formatOrderAmount(order.total_amount_usd, order.currency, rates)}</span></div>
          </section>

          {/* No heading around this: the block renders nothing when there is no
              stage and no way to pay, and a standing heading would announce an
              absence the customer cannot act on. The payment controls sit inside
              the stage rather than beside it, so an order waiting for payment
              carries the way to pay directly under the line that says so. */}
          <>{refundProgress(order) && <p role="status" className="text-ui-14 text-tea-text">{refundProgress(order)}{order.refund_required && ` · ${formatOrderAmount(order.refund_due_usd || 0, order.currency, rates)} remaining`}</p>}</>
          <OrderJourneyStatus journey={journey}>
            {offersPayment && (
              <div className="space-y-4">
                <PayOrderAction payment={order.payment} reference={order.invoice_number} />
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
          </OrderJourneyStatus>

          <section className="border-t border-tea-border pt-6">
            <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text mb-2`}>Questions about this order?</h2>
            <p className="text-ui-13 text-tea-text-sec mb-4">Contact the tea house for an update or inquiry.</p>
            {order.contact.whatsapp ? (
              <a
                data-testid="order-contact-action"
                href={`https://wa.me/${order.contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello, I have a question about order ${order.invoice_number}.`)}`}
                className="btn-primary"
                target="_blank"
                rel="noreferrer"
              >
                Ask about this order on WhatsApp
              </a>
            ) : order.contact.email ? (
              <a
                data-testid="order-contact-action"
                href={`mailto:${order.contact.email}?subject=${encodeURIComponent(`Question about order ${order.invoice_number}`)}`}
                className="btn-primary"
              >
                Ask about this order by email
              </a>
            ) : (
              <p className="text-ui-13 text-tea-text-sec">Contact details are unavailable for this order.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
