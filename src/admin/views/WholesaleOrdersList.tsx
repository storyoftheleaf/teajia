import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppStore, selectHasBundle } from '../../lib/store';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { useStepParam } from '../../hooks/useStepParam';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { Figure, IndexFrame, IndexRow, Settled } from '../components/IndexRow';
import { ActionWord, Trouble } from '../components/Sheet';
import { Dot, NOTE, Waits } from '../components/sendType';
import type { WholesaleOrderStatus, WholesaleOrderSummary } from '../../types';

// ── WholesaleOrdersList: Surface 9 (index) per docs/NETWORK_UI_BRIEF.md ─────
//
// /admin/network/wholesale
// All orders where the caller is buyer or supplier.
// Two filter dimensions: role (all / buyer / supplier) + state (open / closed).
// Rows in the shared index (IndexRow). No pills, no status badges, type and space only.
// Stock operators see incoming wholesale orders.

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
}

function formatAmount(amount: number | null, currency: string): string {
  if (amount == null) return '';
  return `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function statusLabel(status: WholesaleOrderStatus): string {
  return status.toUpperCase();
}

/** Placeholder tile word for an order with no date; naming is Adrian's. */
const TILE_ORDER = 'Order';

function isClosed(order: WholesaleOrderSummary, hasSell: boolean): boolean {
  const invoiced = order.invoiced ?? Boolean(order.invoice_id_supplier && order.invoice_id_buyer);
  return order.status === 'cancelled' || (order.status === 'received' && (!hasSell || invoiced));
}

const SkeletonRow: React.FC = () => (
  <li className="animate-pulse border-b border-tea-border px-3 py-4 last:border-b-0">
    <div className="mb-2 h-4 w-2/3 rounded-md bg-tea-surface" />
    <div className="h-3 w-1/2 rounded-md bg-tea-surface" />
  </li>
);

interface OrderRowProps {
  order: WholesaleOrderSummary;
  callerAccountId: string;
  hasSell: boolean;
  onClick: () => void;
}

/** One order as a line of the shared index: the day it was sent, who it is with, its total, and where it stands. */
const OrderRow: React.FC<OrderRowProps> = ({ order, callerAccountId, hasSell, onClick }) => {
  const isBuyer = order.buyer_account_id === callerAccountId;
  const partnerName = isBuyer ? order.supplier_name ?? 'Incoming order' : order.buyer_name;
  const when = order.submitted_at ?? order.created_at;
  const date = when ? new Date(when) : null;
  const dated = date && !isNaN(date.getTime()) ? date : null;
  const dateLabel = formatDate(when);

  const totalLine = !hasSell ? null : order.total_amount != null
    ? `${formatAmount(order.total_amount, order.currency)} total`
    : order.subtotal_amount != null
      ? `${formatAmount(order.subtotal_amount, order.currency)} + shipping`
      : null;

  return (
    <IndexRow
      day={dated ? String(dated.getDate()) : undefined}
      word={dated ? undefined : TILE_ORDER}
      caption={dated ? dated.toLocaleDateString(undefined, { month: 'short' }) : ''}
      ground={isBuyer ? 'Sheng' : 'Oolong'}
      lead={isBuyer ? (order.supplier_name ? 'Buying from' : 'Wholesale') : 'Supplying to'}
      name={partnerName}
      note={<>{order.item_count === 1 ? '1 tea' : `${order.item_count} teas`}{dateLabel && <><Dot />{dateLabel}</>}</>}
      figureUnder
      figure={totalLine ? <Figure>{totalLine}</Figure> : undefined}
      state={order.status
        ? isClosed(order, hasSell) ? <Settled>{statusLabel(order.status)}</Settled> : <Waits>{order.status === 'received' ? 'Awaiting invoicing' : statusLabel(order.status)}</Waits>
        : undefined}
      onToggle={onClick}
    />
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────

type RoleFilter = 'all' | 'buyer' | 'supplier';
type StateFilter = 'open' | 'closed';

interface WholesaleOrdersListProps {
  /** When rendered inside the Network hub, drop the page-level top/bottom padding. */
  embedded?: boolean;
}

export const WholesaleOrdersList: React.FC<WholesaleOrdersListProps> = ({ embedded = false }) => {
  const hasSell = useAppStore(s => selectHasBundle(s, 'sell'));
  const hasStock = useAppStore(s => selectHasBundle(s, 'stock'));
  const accountId = useAppStore(s => s.activeAccountId ?? '');
  const navigate = useNavigate();
  const outerClass = embedded
    ? 'mx-auto w-full max-w-6xl px-4 pb-nav-gap md:px-6'
    : 'mx-auto w-full max-w-6xl px-4 pb-nav-gap pt-6 md:px-6';

  const [roleParam, setRoleParam] = useStepParam('role', 'all');
  const [stateParam, setStateParam] = useStepParam('state', 'open');
  const roleFilter: RoleFilter = !hasSell ? 'buyer' : roleParam === 'buyer' || roleParam === 'supplier' ? roleParam : 'all';
  const stateFilter: StateFilter = stateParam === 'closed' ? 'closed' : 'open';
  const scope = usePrivateQueryScope();
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ['wholesale-orders', ...scope.key, hasSell, roleFilter],
    queryFn: async () => api.wholesale.listOrders({ role: roleFilter === 'all' ? undefined : roleFilter }),
    enabled: scope.ready && (hasSell || hasStock),
  });
  const orders = scope.ready ? data?.orders.filter(order => (
    stateFilter === 'closed' ? isClosed(order, hasSell) : !isClosed(order, hasSell)
  )) : undefined;

  // Bundle gate
  if (!hasSell && !hasStock) {
    return (
      <div className={outerClass}>
        <p className={`${NOTE} text-ui-15`}>
          This page requires Stock or Sell access.
        </p>
      </div>
    );
  }

  const count = orders?.length ?? 0;
  const stateLabel = stateFilter === 'open' ? 'active' : 'closed';
  const subtitle = count ? `${count} ${stateLabel} ${count === 1 ? 'order' : 'orders'}.` : null;

  return (
    <div className={outerClass}>
      <div className="max-w-[640px]">
        <header className="flex flex-wrap items-baseline gap-x-4 pb-2 pt-6">
          <h1 className="font-display text-ui-26 font-normal tracking-[0.02em] text-tea-text">Wholesale</h1>
          {subtitle && <p className={`${NOTE} text-ui-13`}>{subtitle}</p>}
        </header>

        <div className="flex flex-wrap items-center justify-between gap-x-8 border-y border-tea-border">
          {hasSell && <CapsTabs ariaLabel="Your role" active={roleFilter}
            onChange={id => setRoleParam(id, { refine: true })} // history: refine
            tabs={[{ id: 'all', label: 'All' }, { id: 'buyer', label: 'As buyer' }, { id: 'supplier', label: 'As supplier' }]} />}
          <CapsTabs ariaLabel="Open or closed" active={stateFilter}
            onChange={id => setStateParam(id, { refine: true })} // history: refine
            tabs={[{ id: 'open', label: 'Pending' }, { id: 'closed', label: 'Closed' }]} />
        </div>

        {isError && <Trouble className="mt-4" onRetry={() => { void refetch(); }}>Could not load wholesale orders.</Trouble>}

        {isPending && (
          <IndexFrame className="mt-6 w-full">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </IndexFrame>
        )}

        {orders?.length === 0 && (
          <p className={`${NOTE} mt-6 text-ui-15`}>
            {hasSell ? 'No wholesale orders in this view.' : stateFilter === 'open' ? 'No wholesale shipments to receive.' : 'No received wholesale shipments.'}
          </p>
        )}

        {orders && orders.length > 0 && (
          <IndexFrame className="mt-6 w-full">
            {orders.map(o => (
              <OrderRow
                key={o.id}
                order={o}
                callerAccountId={accountId}
                hasSell={hasSell}
                onClick={() => navigate(`/admin/network/wholesale/${o.id}/timeline`)}
              />
            ))}
          </IndexFrame>
        )}

        {hasSell && <div className="mt-4">
          <ActionWord onClick={() => navigate('/admin/network/wholesale/new')}>Start a new order →</ActionWord>
        </div>}
      </div>
    </div>
  );
};
