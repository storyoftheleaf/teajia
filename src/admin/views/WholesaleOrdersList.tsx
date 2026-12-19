import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppStore, selectHasBundle } from '../../lib/store';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { useStepParam } from '../../hooks/useStepParam';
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
// Sell bundle required.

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

function isClosedStatus(status: WholesaleOrderStatus): boolean {
  return status === 'received' || status === 'cancelled';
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
  onClick: () => void;
}

/** One order as a line of the shared index: the day it was sent, who it is with, its total, and where it stands. */
const OrderRow: React.FC<OrderRowProps> = ({ order, callerAccountId, onClick }) => {
  const isBuyer = order.buyer_account_id === callerAccountId;
  const partnerName = isBuyer ? order.supplier_name : order.buyer_name;
  const when = order.submitted_at ?? order.created_at;
  const date = when ? new Date(when) : null;
  const dated = date && !isNaN(date.getTime()) ? date : null;
  const dateLabel = formatDate(when);

  const totalLine = order.total_amount != null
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
      lead={isBuyer ? 'Buying from' : 'Supplying to'}
      name={partnerName}
      note={<>{order.item_count === 1 ? '1 tea' : `${order.item_count} teas`}{dateLabel && <><Dot />{dateLabel}</>}</>}
      figureUnder
      figure={totalLine ? <Figure>{totalLine}</Figure> : undefined}
      state={order.status
        ? isClosedStatus(order.status) ? <Settled>{statusLabel(order.status)}</Settled> : <Waits>{statusLabel(order.status)}</Waits>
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
  const accountId = useAppStore(s => s.activeAccountId ?? '');
  const navigate = useNavigate();
  const outerClass = embedded
    ? 'mx-auto w-full max-w-6xl px-4 pb-nav-gap md:px-6'
    : 'mx-auto w-full max-w-6xl px-4 pb-nav-gap pt-6 md:px-6';

  const [roleParam, setRoleParam] = useStepParam('role', 'all');
  const [stateParam, setStateParam] = useStepParam('state', 'open');
  const roleFilter: RoleFilter = roleParam === 'buyer' || roleParam === 'supplier' ? roleParam : 'all';
  const stateFilter: StateFilter = stateParam === 'closed' ? 'closed' : 'open';
  const [orders, setOrders] = useState<WholesaleOrderSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const role: 'buyer' | 'supplier' | undefined =
        roleFilter === 'buyer' ? 'buyer'
        : roleFilter === 'supplier' ? 'supplier'
        : undefined;
      const data = await api.wholesale.listOrders({ role });
      // Filter by state client-side (open vs closed)
      const filtered = data.orders.filter(o =>
        stateFilter === 'closed' ? isClosedStatus(o.status) : !isClosedStatus(o.status),
      );
      setOrders(filtered);
    } catch (err: unknown) {
      if (orders === null) setOrders([]);
      setError("Couldn't reach the server. Showing the last known state.");
    } finally {
      setLoading(false);
    }
  }, [roleFilter, stateFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void load(); }, [load]);

  // Bundle gate
  if (!hasSell) {
    return (
      <div className={outerClass}>
        <p className={`${NOTE} text-ui-15`}>
          This page requires the Sell bundle. Ask your owner.
        </p>
      </div>
    );
  }

  // Count summary for subtitle
  const activeCount = orders?.filter(o => !isClosedStatus(o.status)).length ?? 0;
  const closedCount = orders?.filter(o => isClosedStatus(o.status)).length ?? 0;

  const subtitle =
    orders == null ? null
    : stateFilter === 'open'
      ? activeCount === 1 ? '1 active order.' : activeCount > 0 ? `${activeCount} active orders.` : null
      : closedCount === 1 ? '1 closed order.' : closedCount > 0 ? `${closedCount} closed orders.` : null;

  return (
    <div className={outerClass}>
      <div className="max-w-[640px]">
        <header className="flex flex-wrap items-baseline gap-x-4 pb-2 pt-6">
          <h1 className="font-display text-ui-26 font-normal tracking-[0.02em] text-tea-text">Wholesale</h1>
          {subtitle && <p className={`${NOTE} text-ui-13`}>{subtitle}</p>}
        </header>

        <div className="flex flex-wrap items-center justify-between gap-x-8 border-y border-tea-border">
          <CapsTabs ariaLabel="Your role" active={roleFilter}
            onChange={id => setRoleParam(id, { refine: true })} // history: refine
            tabs={[{ id: 'all', label: 'All' }, { id: 'buyer', label: 'As buyer' }, { id: 'supplier', label: 'As supplier' }]} />
          <CapsTabs ariaLabel="Open or closed" active={stateFilter}
            onChange={id => setStateParam(id, { refine: true })} // history: refine
            tabs={[{ id: 'open', label: 'Pending' }, { id: 'closed', label: 'Closed' }]} />
        </div>

        {error && <Trouble className="mt-4" onRetry={() => { void load(); }}>{error}</Trouble>}

        {loading && orders === null && (
          <IndexFrame className="mt-6 w-full">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </IndexFrame>
        )}

        {!loading && orders !== null && orders.length === 0 && (
          <p className={`${NOTE} mt-6 text-ui-15`}>
            No wholesale orders yet. Start one from a tea you carry, or from
            the network catalog. The supplier sees it on submit.
          </p>
        )}

        {orders !== null && orders.length > 0 && (
          <IndexFrame className="mt-6 w-full">
            {orders.map(o => (
              <OrderRow
                key={o.id}
                order={o}
                callerAccountId={accountId}
                onClick={() => navigate(`/admin/network/wholesale/${o.id}/timeline`)}
              />
            ))}
          </IndexFrame>
        )}

        <div className="mt-4">
          <ActionWord onClick={() => navigate('/admin/network/wholesale/new')}>Start a new order →</ActionWord>
        </div>
      </div>
    </div>
  );
};
