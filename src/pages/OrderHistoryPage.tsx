import { PageTop } from '../components/shared/PageTop';
import { LoadFailed } from '../components/shared/LoadFailed';
import { WhatThereIs, tableDoors } from '../components/teaTable/WhatThereIs';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { refundProgress } from '../lib/orderTrackingDomain';
import { api, hasToken } from '../lib/api';
import { REVOCABLE_QUERY } from '../lib/revocableQuery';
import { Icons } from '../components/Icons';
import { useRates } from '../admin/hooks/useAdminData';
import { formatOrderAmount } from '../lib/orderMoney';
import { useBaliReceipts } from '../components/shared/useBaliReceipts';
import { PayOrderAction } from '../components/shared/PayOrderAction';
import { ReportPaymentAction } from '../components/shared/ReportPaymentAction';
import { OrderJourneyStatus } from '../components/shared/OrderJourneyStatus';
import { normalizeJourney, offersOrderPayment } from '../components/shared/orderJourneyDomain';
import { SampleHistorySection } from './SampleHistoryPage';
import { serverStampDate } from '../lib/serverStamp';

function formatDate(iso: string): string {
  const d = serverStampDate(iso);
  if (!d) return iso;
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function OrderHistoryPage() {
  const navigate = useNavigate();
  const authed = hasToken();
  const { data: rates = [] } = useRates();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!authed) {
      navigate(`/signin?returnTo=${encodeURIComponent('/account/orders')}`, { replace: true });
    }
  }, [authed, navigate]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['me', 'orders'],
    queryFn: () => api.me.orders(),
    // Offline is a failed read with Try again, never a paused one that reads as not found.
    networkMode: 'always',
    enabled: authed,
    ...REVOCABLE_QUERY,
  });

  const orders = useBaliReceipts(data?.orders ?? []);
  if (!authed) return null;

  return (
    <div className="page-column pb-nav-gap-lg animate-[fadeIn_0.5s_ease-out]">
      <PageTop back title="Order history" line="Follow your requests, payments, deliveries and refunds here." />

      {isLoading && (
        <div className="space-y-3" role="status" aria-label="Loading orders">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-20 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
          ))}
        </div>
      )}

      {isError && !isLoading && (
        <LoadFailed className="justify-center rounded border border-tea-border bg-tea-surface p-6 text-center"
          sentence="We couldn’t load your orders just now." onRetry={() => void refetch()} />
      )}

      {!isLoading && !isError && orders.length === 0 && (
        <div data-testid="orders-onward">
          <p className="text-ui-14 text-tea-text-sec">
            Orders placed while signed in appear here. For an earlier guest order, use its private tracking link.
          </p>
          <WhatThereIs rooms={1} doors={tableDoors()} />
        </div>
      )}

      {!isLoading && !isError && orders.length > 0 && (
        <ul className="space-y-2">
          {orders.map(order => {
            // Same derived stage the detail page reads, so a customer moving
            // between the two never sees the order described two ways.
            const { receipt } = order;
            const journey = receipt?.journey ?? normalizeJourney(order.journey);
            const refundLabel = refundProgress(order, journey);
            const amountLabel = receipt ? (receipt.bali.total_idr == null ? 'Subtotal' : '') : order.quote_before_payment ? 'Estimate' : '';
            const amount = receipt?.amount ?? formatOrderAmount(order.total_amount_usd, order.currency, rates);
            const offersPayment = receipt ? receipt.canPay || receipt.canPayCash : !order.quote_before_payment && offersOrderPayment(order.status, journey, order.payment);
            return (
            <li key={order.id}>
              <button
                type="button"
                onClick={() => navigate(`/account/orders/${encodeURIComponent(order.id)}`)}
                className="w-full min-h-tap border border-tea-border bg-tea-surface px-4 py-3 flex items-center justify-between gap-4 text-left hover:border-tea-gold/30 transition-colors"
                aria-label={`${order.invoice_number}, ${journey?.label ?? order.status}, ${amountLabel ? amountLabel + ' ' : ''}${amount}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-ui-13 text-tea-text">{order.invoice_number}</span>
                    {/* The invoice word (Draft, Pending, Filled) is Adrian's own
                        filing. The row shows the customer's stage instead, and
                        shows nothing at all when there is no stage to show. */}
                    <OrderJourneyStatus journey={journey} variant="inline" />
                    {refundLabel && <span className="text-ui-12 text-tea-text-sec">{refundLabel}</span>}
                  </div>
                  <p className="text-ui-12 text-tea-text-sec mt-1">
                    {formatDate(order.created_at)}
                    {order.line_items_count > 0 && (
                      <span> · {order.line_items_count} {order.line_items_count === 1 ? 'item' : 'items'}</span>
                    )}
                    {receipt?.canPayCash && <span> · Cash at pickup</span>}
                  </p>
                </div>
                <div className="text-right flex items-center gap-2 shrink-0">
                  <p className="text-ui-14 text-tea-text font-medium">
                    {amountLabel && <span className="block text-ui-12 text-tea-text-sec">{amountLabel}</span>}
                    {amount}
                  </p>
                  <Icons.ChevronRight className="w-4 h-4 text-tea-text-sec" aria-hidden="true" />
                </div>
              </button>
              {/* Outside the row button, never inside it: a link nested in a
                  button is not a thing a browser can resolve. Gated on the
                  stage as well as the balance, so a closed order never carries
                  an invitation to send money against it. */}
              {offersPayment && (
                <>
                  <PayOrderAction payment={receipt && !receipt.canPay ? null : order.payment} cashAtPickup={receipt?.canPayCash}
                    reference={order.invoice_number} className="mt-2 px-4"
                    confirmTotal={Boolean(receipt)} reservationDeadline={receipt?.deadline} />
                  {/* Collapsed to a single line until it is used, so a list of
                      orders stays a list rather than a column of forms. */}
                  {!receipt && <ReportPaymentAction
                    payment={order.payment}
                    source={{ kind: 'account', invoiceId: order.id }}
                    onReported={() => {
                      void queryClient.invalidateQueries({ queryKey: ['me', 'orders'] });
                    }}
                    className="mt-2 px-4"
                  />}
                </>
              )}
            </li>
            );
          })}
        </ul>
      )}

      {/* Samples sent to this person live with what they bought (their own
          Your Table tile until 2026-09-29). Absent when there are none. */}
      <div className="mt-12">
        <SampleHistorySection embedded />
      </div>
    </div>
  );
}
