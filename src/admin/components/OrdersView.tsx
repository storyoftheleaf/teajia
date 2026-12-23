import React, { useState, useMemo, useEffect, useRef } from 'react';
import { stampMoment } from '../../lib/serverStamp';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OrderRefund } from './OrderRefund';
import { refundProgress } from '../../lib/orderTrackingDomain';
import { api, AUTH_TOKEN_CHANGED_EVENT, isTokenScopedToAccount } from '../../lib/api';
import type { InvoiceWithItems, Product } from '../types';
import { openWhatsAppStatus, buildQuickInvoiceDraftParam } from '../../lib/whatsapp';
import { ArrowUpRight, Loader2, Search, X, PackageCheck, Plus, StickyNote, Check } from 'lucide-react';
import Fuse from 'fuse.js';
import { useProducts } from '../hooks/useAdminData';
import { useToast } from './Toast';
import { ConfirmModal } from './ConfirmModal';
import { SplitOrderModal } from './SplitOrderModal';
import { EditOrderModal } from './EditOrderModal';
import { useStepParam } from '../../hooks/useStepParam';
import { QuickInvoiceModal } from './QuickInvoiceModal';
import { Button } from '../../components/shared/Button';
import { OrderAttribution } from './OrderAttribution';
import { OrderPayLink, OrderPayRecipientLine } from './OrderPayLink';
import { OrderPaymentsPanel } from './OrderPayments';
import { useAppStore } from '../../lib/store';
import { SettlementLedger } from './SettlementLedger';
import { OrderShipping } from './OrderShipping';
import { SendRecordPanel } from './SendRecordPanel';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { Book, Figure, IndexFrame, IndexRow, Settled, SheetSlot, SubHead, useIsWide, useSheetHost } from './IndexRow';
import { ActionWord, BoxAction, Sheet, SheetFoot, SheetLine, SheetSection } from './Sheet';
import { CAPS, Dot, MICRO, NOTE, Waits } from './sendType';
import { InvoiceStockPlaces } from './inventory/InvoiceStockPlaces';

// The tile takes one of the shop's liquor grounds by the order's status, so the kinds differ at a glance; the word says which.
const ORDER_GROUND: Record<string, string> = { Draft: 'White', Pending: 'Oolong', Filled: 'Green', Void: 'Dark' };

type StatusFilter = 'all' | 'Draft' | 'Pending' | 'Filled' | 'Void';
type QuickInvoiceUrlPrefill = React.ComponentProps<typeof QuickInvoiceModal>['prefill'];

const VALID_DRAFT_CURRENCIES = new Set(['USD', 'NT', 'Yuan', 'IDR', 'JPY', 'MYR', 'HKD', 'AUD']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function decodeBase64UrlJson(value: string): unknown {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function parseQuickInvoiceDraft(value: string | null): QuickInvoiceUrlPrefill | null {
  if (!value) return null;
  try {
    const draft = decodeBase64UrlJson(value);
    if (!isRecord(draft)) return null;
    const items = Array.isArray(draft.items)
      ? draft.items
        .filter(isRecord)
        .map((item) => ({
          name: typeof item.name === 'string' ? item.name : 'Item',
          productId: typeof item.productId === 'string' ? item.productId : undefined,
          quantity: typeof item.quantity === 'number' ? item.quantity : undefined,
          unit: item.unit === 'pcs' ? 'pcs' as const : 'g' as const,
          price: typeof item.price === 'number' ? item.price : undefined,
        }))
      : undefined;
    const currency = typeof draft.currency === 'string' && VALID_DRAFT_CURRENCIES.has(draft.currency)
      ? draft.currency as QuickInvoiceUrlPrefill extends { currency?: infer C } ? C : never
      : undefined;
    return {
      customerName: typeof draft.customerName === 'string' ? draft.customerName : undefined,
      vendorName: typeof draft.vendorName === 'string' ? draft.vendorName : undefined,
      currency,
      shipping: typeof draft.shipping === 'number' ? draft.shipping : undefined,
      notes: typeof draft.notes === 'string' ? draft.notes : undefined,
      items,
    };
  } catch {
    return null;
  }
}

function paymentLabel(order: Pick<DbOrder, 'payment_status' | 'payment_method'>): string {
  const status = order.payment_status || 'unpaid';
  if (status === 'paid') return order.payment_method ? `Paid · ${order.payment_method}` : 'Paid';
  if (status === 'partial') return 'Partial';
  return 'Unpaid';
}

function stockLabel(order: Pick<DbOrder, 'inventory_deducted' | 'status' | 'stock_exception'>): string {
  if (order.status === 'Void') return 'Void';
  if (order.stock_exception) return 'Stock needs attention';
  return order.inventory_deducted ? 'Deducted on payment' : 'Stock pending';
}

function orderStatusLabel(order: DbOrder): string {
  if (order.status === 'Void') return refundProgress(order) || 'Cancelled';
  if (order.status === 'Draft' && order.source_inquiry_id) return 'Pending request';
  if (canShipNoChargeOrder(order)) return 'No charge, ready to ship';
  if ((order.status === 'Pending' || order.status === 'Draft') && order.payment_status === 'paid' && order.stock_exception) return 'Paid, stock needs attention';
  if (order.status === 'Pending' && order.payment_status === 'paid' && order.shipping_quote_status === 'requested') return 'Tea paid, shipping quote needed';
  if (order.status === 'Pending' && Number(order.payment?.outstanding_usd || 0) > 0 && order.inventory_deducted) return 'Shipping balance due';
  if (order.status === 'Pending' && order.payment_status === 'paid') return 'Paid, awaiting shipment';
  if (order.status === 'Filled') return 'Shipped';
  return order.status;
}

function canShip(order: DbOrder): boolean {
  return order.status === 'Pending' && order.shipping_quote_status !== 'requested' && order.payment_status === 'paid' && order.inventory_deducted && Number(order.payment?.outstanding_usd || 0) <= 0;
}

function canShipNoChargeOrder(order: DbOrder): boolean {
  // The dedicated ship RPC rechecks a zero balance and deducts stock before
  // changing status. A shortage leaves the invoice Pending and stock intact.
  return order.status === 'Pending' && order.shipping_quote_status !== 'requested' && !order.stock_exception && Number(order.computed_total) === 0 && Number(order.shipping_cost_usd || 0) === 0;
}

function notificationLabel(order: DbOrder): string | null {
  if (!order.source_inquiry_id) return null;
  if (order.notification_purpose === 'owner_notification') return 'This order used the earlier owner-alert flow. No customer confirmation was requested.';
  switch (order.notification_status) {
    case 'config_required': return 'Automatic WhatsApp is not connected. The order is saved; contact the customer directly.';
    case 'pending': return 'Customer WhatsApp confirmation queued; delivery is not confirmed.';
    case 'sending': return 'Customer WhatsApp confirmation is being sent; delivery is not confirmed.';
    case 'accepted': return 'WhatsApp accepted the customer confirmation; delivery is not confirmed.';
    case 'retry_scheduled': return 'Customer WhatsApp confirmation will be retried; delivery is not confirmed.';
    case 'review_required':
    case 'failed': return 'Automatic notification needs attention. The order is saved; contact the customer directly.';
    default: return 'No automatic WhatsApp confirmation requested. The order is saved.';
  }
}

/** DB row shape returned by GET /api/invoices, extends InvoiceWithItems with computed fields */
interface DbOrder extends InvoiceWithItems {
  computed_total?: number;
  items?: DbOrderItem[];
}

/** DB row shape for individual invoice line items */
interface DbOrderItem {
  id?: string;
  product_id?: string;
  given_name?: string;
  product_name?: string;
  custom_name?: string | null;
  quantity: number;
  quantity_unit?: 'g' | 'unit';
  price_at_sale: number;
  product?: Pick<Product, 'givenName' | 'type'>;
}

/** Activity log entry for the invoice timeline */
interface ActivityLogEntry {
  id?: string;
  action: string;
  details?: string;
  user_email?: string;
  created_at: string;
}

export const OrdersView = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const activeAccountId = useAppStore(state => state.activeAccountId);
  const [tokenRevision, setTokenRevision] = useState(0);
  const tokenScoped = isTokenScopedToAccount(activeAccountId);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [viewingInvoice, setViewingInvoice] = useState<DbOrder | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showSettlements, setShowSettlements] = useState(false);
  const { data: products = [] } = useProducts();
  const isWide = useIsWide();
  const sheetHost = useSheetHost();

  // Confirm modal state
  const [confirmState, setConfirmState] = useState<{
    type: 'ship' | 'no-charge-ship' | 'void' | 'delete' | 'accept-unpriced' | 'taken-by-hand';
    invoice: DbOrder;
    stockImpact?: { name: string; current: number; after: number; unit: string }[];
    /** Lines still at no price, named, when the server refused to send. */
    unpricedLines?: string[];
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [retryingStock, setRetryingStock] = useState(false);

  // Split & Edit modal state
  const [splitInvoice, setSplitInvoice] = useState<DbOrder | null>(null);
  // The invoice being edited is a step in the address, so Back closes it.
  const [editId, setEditId] = useStepParam('edit');
  // The open invoice is a step in the address too, so Your Table (and Back)
  // can open and close it: /admin/activity?invoice=<id>.
  const [invoiceParam, setInvoiceParam] = useStepParam('invoice');
  const openingInvoice = useRef<string | null>(null);

  // Quick Invoice + link-later state
  const [showQuickInvoice, setShowQuickInvoice] = useState(false);
  const [quickInvoicePrefill, setQuickInvoicePrefill] = useState<QuickInvoiceUrlPrefill | null>(null);

  useEffect(() => {
    const draftParam = searchParams.get('draft');
    if (searchParams.get('qi') === '1' || draftParam) {
      const prefill = parseQuickInvoiceDraft(draftParam);
      setQuickInvoicePrefill(prefill);
      if (draftParam && !prefill) showToast('Could not read invoice draft link.', 'error');
      setShowQuickInvoice(true);
      setSearchParams(prev => {
        const n = new URLSearchParams(prev);
        n.delete('qi');
        n.delete('draft');
        return n;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams, showToast]);
  const [linkState, setLinkState] = useState<{ itemIndex: number; query: string } | null>(null);

  const productFuse = useMemo(() => new Fuse(products, {
    keys: ['givenName', 'productName'],
    threshold: 0.35,
    ignoreLocation: true,
  }), [products]);

  const linkSuggestions = useMemo(() => {
    if (!linkState?.query.trim()) return products.filter(p => p.status === 'Active').slice(0, 8);
    return productFuse.search(linkState.query).map(r => r.item).slice(0, 8);
  }, [linkState?.query, productFuse, products]);

  // Timeline state for invoice detail
  const [invoiceTimeline, setInvoiceTimeline] = useState<ActivityLogEntry[]>([]);

  useEffect(() => {
    setViewingInvoice(null);
    setInvoiceTimeline([]);
  }, [activeAccountId]);

  useEffect(() => {
    const handleTokenChange = () => setTokenRevision(revision => revision + 1);
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, handleTokenChange);
    return () => window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, handleTokenChange);
  }, []);

  const [pageSize, setPageSize] = useState(50);
  const ordersQuery = useQuery<DbOrder[]>({
    queryKey: ['orders', activeAccountId, tokenRevision, pageSize],
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    enabled: tokenScoped,
    queryFn: async () => {
      const requestAccount = activeAccountId;
      const result = await api.invoices.list(pageSize) as DbOrder[];
      if (useAppStore.getState().activeAccountId !== requestAccount || !isTokenScopedToAccount(requestAccount)) {
        throw new Error('Account scope changed');
      }
      return result;
    }
  });
  const orders = tokenScoped ? ordersQuery.data || [] : [];
  const editInvoice = editId
    ? orders.find(order => order.id === editId) ?? (viewingInvoice?.id === editId ? viewingInvoice : null)
    : null;
  const setEditInvoice = (order: DbOrder | null) => setEditId(order ? order.id : null);
  const closeInvoice = () => {
    setViewingInvoice(null);
    setInvoiceTimeline([]);
    openingInvoice.current = null;
    if (invoiceParam) setInvoiceParam(null);
  };
  const isLoading = !tokenScoped || ordersQuery.isPending;
  const refetch = ordersQuery.refetch;

  // Pipeline summary
  const summary = useMemo(() => {
    const draft = orders.filter((o) => o.status === 'Draft').length;
    const pending = orders.filter((o) => o.status === 'Pending').length;
    const filled = orders.filter((o) => o.status === 'Filled').length;
    const voided = orders.filter((o) => o.status === 'Void').length;
    const filledTotal = orders
      .filter((o) => o.status === 'Filled')
      .reduce((sum: number, o) => sum + (Number(o.computed_total) || 0) + (Number(o.shipping_cost_usd) || 0), 0);
    return { draft, pending, filled, voided, filledTotal };
  }, [orders]);

  const handleView = async (invoice: DbOrder) => {
    const requestAccount = activeAccountId;
    const requestIsCurrent = () => useAppStore.getState().activeAccountId === requestAccount && isTokenScopedToAccount(requestAccount);
    if (!requestIsCurrent()) return;
    try {
      const items = await api.invoices.getItems(invoice.id);
      if (!requestIsCurrent()) return;
      // Closed (or Back pressed) while the lines were loading: stay closed.
      if (openingInvoice.current !== invoice.id) return;
      setViewingInvoice({ ...invoice, items });
      // Fetch timeline
      try {
        const timeline = await api.activityLogs.list({ entity_id: invoice.id, limit: 20 });
        if (!requestIsCurrent()) return;
        setInvoiceTimeline(timeline?.logs || []);
      } catch {
        if (requestIsCurrent()) setInvoiceTimeline([]);
      }
    } catch {
      if (requestIsCurrent()) showToast("Could not load invoice details.", 'error');
    }
  };

  // A confirmed or rejected payment rewrites what the order is owed, and those
  // three numbers live on the invoice rather than on the payments list. Pull the
  // list again and fold the fresh row into the open modal, keeping the line
  // items already loaded into it.
  // Open the invoice the address names; leaving the step (Back) closes it.
  useEffect(() => {
    if (!invoiceParam) {
      openingInvoice.current = null;
      if (viewingInvoice) { setViewingInvoice(null); setInvoiceTimeline([]); }
      return;
    }
    if (viewingInvoice?.id === invoiceParam || openingInvoice.current === invoiceParam) return;
    const order = orders.find(candidate => candidate.id === invoiceParam);
    if (!order) {
      // Your Table lists up to 200 invoices; the page shows 50. Read more once.
      if (!ordersQuery.isFetching && pageSize < 200) setPageSize(200);
      return;
    }
    openingInvoice.current = invoiceParam;
    void handleView(order);
  }, [invoiceParam, orders]);

  const refreshViewedInvoice = async (requireFresh = false) => {
    const result = await refetch();
    if (result.isError && requireFresh) throw new Error('Could not refresh order balance');
    setViewingInvoice((prev) => {
      if (!prev) return prev;
      const fresh = (result.data || []).find((order) => order.id === prev.id);
      return fresh ? { ...prev, ...fresh, items: prev.items } : prev;
    });
  };

  const refreshEditedInvoice = async () => {
    const id = editInvoice?.id;
    const result = await refetch();
    const updated = result.data?.find(order => order.id === id);
    if (updated && openingInvoice.current === id) await handleView(updated);
  };

  // Promote a Draft (e.g. created from a collection recipient's confirmed picks)
  // into a normal Pending order, so it can be edited and fulfilled.
  const acceptDraft = async (invoice: DbOrder, allowUnpriced = false) => {
    try {
      await api.invoices.update(invoice.id, {
        status: 'Pending',
        ...(allowUnpriced ? { allow_unpriced_lines: true } : {}),
      });
      setViewingInvoice((prev) => prev ? { ...prev, status: 'Pending' } : null);
      setConfirmState(null);
      refetch();
      showToast(Number(invoice.computed_total) + Number(invoice.shipping_cost_usd || 0) === 0
        ? `No-charge order ${invoice.invoice_number} accepted. Review stock before shipping.`
        : `Order ${invoice.invoice_number} accepted. Review payment before shipping.`, 'success');
    } catch (err: any) {
      // A line still at no price is a question, not a fault. Converting leaves
      // a retired tea at zero on purpose, so the operator is the one who knows
      // whether it is meant to be free.
      if (err?.data?.code === 'invoice_has_unpriced_lines') {
        const lines = Array.isArray(err.data?.details?.lines) ? err.data.details.lines as string[] : [];
        setConfirmState({ type: 'accept-unpriced', invoice, unpricedLines: lines });
        return;
      }
      showToast(err?.message || 'Could not accept this draft. Try again.', 'error');
    }
  };

  const openShipConfirm = (invoice: DbOrder) => {
    setConfirmState({ type: 'ship', invoice });
  };

  const openNoChargeShipConfirm = async (invoice: DbOrder) => {
    try {
      const items = await api.invoices.getItems(invoice.id) as DbOrderItem[];
      const quantities = new Map<string, { name: string; quantity: number }>();
      for (const item of items) {
        if (!item.product_id) continue;
        const prior = quantities.get(item.product_id);
        quantities.set(item.product_id, {
          name: item.given_name || item.product_name || prior?.name || 'Item',
          quantity: (prior?.quantity || 0) + (Number(item.quantity) || 0),
        });
      }
      const stockImpact = Array.from(quantities, ([productId, line]) => {
        const product = products.find(product => product.id === productId);
        const unit = product?.type === 'Teaware' ? ' pieces' : 'g';
        const current = Number(product?.type === 'Teaware' ? product.quantityUnits : product?.stockGrams) || 0;
        return { name: line.name, current, after: current - line.quantity, unit };
      });
      setConfirmState({ type: 'no-charge-ship', invoice, stockImpact });
    } catch {
      showToast('Could not review stock for this no-charge order.', 'error');
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      if (confirmState.type === 'accept-unpriced') {
        // acceptDraft reports its own outcome and reopens this dialog if the
        // server refuses again, so nothing else runs for this branch. Falling
        // through to the shared cleanup below is what stops the button
        // spinning.
        await acceptDraft(confirmState.invoice, true);
      } else if (confirmState.type === 'ship') {
        await api.rpc.shipInvoice(confirmState.invoice.id);
        showToast('Order marked shipped.', 'success');
      } else if (confirmState.type === 'taken-by-hand') {
        await api.rpc.stockTakenByHand(confirmState.invoice.id);
        showToast('Settled. No stock taken again.', 'success');
        await refreshViewedInvoice();
      } else if (confirmState.type === 'no-charge-ship') {
        await api.rpc.shipInvoice(confirmState.invoice.id);
        showToast('No-charge order shipped. Stock deducted.', 'success');
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else if (confirmState.type === 'void') {
        const result = await api.rpc.cancelInvoice(confirmState.invoice.id);
        showToast(result.refund_required ? 'Order cancelled. Refund needed; payment record preserved.' : 'Order cancelled.', 'success');
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else if (confirmState.type === 'delete') {
        await api.invoices.delete(confirmState.invoice.id);
        showToast('Invoice deleted.', 'success');
      }
      refetch();
    } catch (err: any) {
      const action = confirmState?.type === 'void' ? 'void order' : confirmState?.type === 'delete' ? 'delete invoice' : confirmState?.type === 'ship' ? 'mark shipped' : 'update order status';
      showToast(`Could not ${action}: ${err.message}`, 'error');
    }
    setConfirmLoading(false);
    setConfirmState(null);
  };

  const retryStock = async (invoice: DbOrder) => {
    setRetryingStock(true);
    try {
      await api.rpc.retryPaidStock(invoice.id);
      showToast('Stock deduction retried.', 'success');
      queryClient.invalidateQueries({ queryKey: ['products'] });
      await refreshViewedInvoice();
    } catch (error: any) {
      showToast(error?.message || 'Stock still needs attention.', 'error');
    } finally {
      setRetryingStock(false);
    }
  };

  const handleLinkProduct = async (product: { id: string; givenName?: string; productName?: string }) => {
    if (!viewingInvoice || !linkState) return;
    const targetItem = (viewingInvoice.items || [])[linkState.itemIndex];
    if (!targetItem?.id) return;
    try {
      const result = await api.rpc.linkLineItem(viewingInvoice.id, targetItem.id, product.id);
      const updatedItems = (viewingInvoice.items || []).map((item, idx) => {
        if (idx !== linkState.itemIndex) return item;
        return { ...item, product_id: product.id, given_name: product.givenName, product_name: product.productName, custom_name: null };
      });
      setViewingInvoice((prev) => prev ? { ...prev, items: updatedItems } : null);
      setLinkState(null);
      const msg = result?.inventory_deducted ? 'Item linked & stock deducted.' : 'Item linked to inventory.';
      showToast(msg, 'success');
      queryClient.invalidateQueries({ queryKey: ['products'] });
    } catch (err: any) {
      showToast(`Could not link item to product: ${err.message}`, 'error');
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    // The invoice id is matched exactly as well as by name or number: an
    // inquiry that has already been converted knows only the id of the order
    // it became, and "open that order" has to land on it.
    if (o.id?.toLowerCase() === q) return true;
    return o.customer_name?.toLowerCase().includes(q) || o.invoice_number?.toLowerCase().includes(q);
  });

  const getDaysAge = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  };

  if (showSettlements) return (
    <div className="h-full min-w-0 overflow-auto bg-tea-bg pb-nav">
      <div className="sticky top-0 z-sticky border-b border-tea-border bg-tea-bg/90 px-4 py-2 backdrop-blur-md md:px-6">
        <div className="mx-auto flex min-h-tap w-full max-w-5xl items-center">
          <button type="button" onClick={() => setShowSettlements(false)} className="tap-target text-ui-12 font-medium text-tea-text-sec hover:text-tea-text active:scale-[0.98]">Back to orders</button>
        </div>
      </div>
      <SettlementLedger />
    </div>
  );

  if (isLoading) return <div className="p-12 text-center text-tea-text-sec font-serif italic"><Loader2 className="animate-spin inline" /></div>;

  const claimsOf = (order: DbOrder) => Number(order.payment?.claims_pending) || 0;
  // A payment the buyer reported waits on a confirmation, so those orders lead the list.
  const awaiting = filteredOrders.filter(order => order.status !== 'Void' && claimsOf(order) > 0);
  const rest = awaiting.length > 0 ? filteredOrders.filter(order => !awaiting.includes(order)) : filteredOrders;
  const toggleInvoice = (order: DbOrder) => {
    // Pressing the open one closes it; one that is still loading stays on its way open.
    if (viewingInvoice?.id === order.id) closeInvoice(); else setInvoiceParam(order.id);
  };
  const openCustomer = (order: DbOrder) => {
    navigate(order.customer_id
      ? `/admin/people/${order.customer_id}`
      : `/admin/people?search=${encodeURIComponent(order.customer_name || '')}`);
  };

  const sheet = viewingInvoice ? (
    <Sheet
      label="Order details"
      kind="Invoice Details"
      refText={viewingInvoice.invoice_number}
      refIsFigure
      title={viewingInvoice.customer_name || 'No name'}
      titleLink={{ title: 'View customer profile', onClick: () => { setViewingInvoice(null); navigate(`/admin/people?search=${encodeURIComponent(viewingInvoice.customer_name || '')}`); } }}
      sub={<>
        {new Date(viewingInvoice.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        <Dot />{orderStatusLabel(viewingInvoice)}<Dot />{paymentLabel(viewingInvoice)}
        {viewingInvoice.website_order_reference && <><Dot />Website order {viewingInvoice.website_order_reference}</>}
      </>}
      next={viewingInvoice.status === 'Draft' ? (
        <>
          <span className={`${NOTE} min-w-0 flex-1 basis-full text-ui-13`}>Review the requested teas, prices and delivery details before accepting. No stock has been reserved yet.</span>
          <BoxAction onClick={() => acceptDraft(viewingInvoice)}><Check size={12} /> Accept &amp; Make Order</BoxAction>
          <ActionWord onClick={() => setEditInvoice(viewingInvoice)}>Edit draft invoice</ActionWord>
        </>
      ) : canShip(viewingInvoice) ? (
        <>
          <span className={`${NOTE} text-ui-13`}>{orderStatusLabel(viewingInvoice)}</span>
          <BoxAction onClick={() => { closeInvoice(); openShipConfirm(viewingInvoice); }}><PackageCheck size={12} /> Mark Shipped</BoxAction>
        </>
      ) : canShipNoChargeOrder(viewingInvoice) ? (
        <>
          <span className={`${NOTE} text-ui-13`}>{orderStatusLabel(viewingInvoice)}</span>
          <BoxAction onClick={() => { void openNoChargeShipConfirm(viewingInvoice); }}><PackageCheck size={12} /> Fulfill no-charge order</BoxAction>
        </>
      ) : undefined}
    >
      <ActionWord className="absolute right-2 top-1 lg:hidden" aria-label="Close" onClick={closeInvoice}><X size={18} /></ActionWord>

      {notificationLabel(viewingInvoice) && <p role="status" className={`${NOTE} mt-2 text-ui-13`}>{notificationLabel(viewingInvoice)}</p>}

      {viewingInvoice.stock_exception && viewingInvoice.payment_status === 'paid' && (
        <div role="alert" className="mt-5 space-y-2 rounded-md bg-tea-bg px-4 py-3">
          <p className="text-ui-14 text-tea-text">Payment is recorded, but stock deduction needs attention. Do not ship yet.</p>
          <p className="text-ui-12 text-tea-text-sec">{viewingInvoice.stock_exception}</p>
          <div className="flex flex-wrap gap-2">
            <BoxAction disabled={retryingStock} onClick={() => { void retryStock(viewingInvoice); }}>{retryingStock ? 'Retrying stock…' : 'Retry stock deduction'}</BoxAction>
            <BoxAction onClick={() => setConfirmState({ type: 'taken-by-hand', invoice: viewingInvoice })}>Already taken out by hand</BoxAction>
          </div>
        </div>
      )}

      {/* Payments live here, on the order detail, rather than in
          EditOrderModal. That modal holds an unsaved form for the line
          items of a Pending order; money should not be committed from
          inside an edit that has not been saved, and a Filled order
          never opens it at all. A reported payment waits on a
          confirmation, so the panel comes before the items. */}
      <div className={`mt-6 flex flex-col ${claimsOf(viewingInvoice) > 0 ? '' : 'flex-col-reverse'}`}>
        <section className="border-t border-tea-border pt-4">
          <OrderPaymentsPanel
            key={viewingInvoice.id}
            readOnly={viewingInvoice.status === 'Void' || viewingInvoice.status === 'Draft'}
            invoiceId={viewingInvoice.id}
            invoiceNumber={viewingInvoice.invoice_number}
            payment={viewingInvoice.payment}
            onChanged={() => { void refreshViewedInvoice(); }}
            className="mb-0"
          />
          {viewingInvoice.status === 'Void' && (viewingInvoice.refund_required || Number(viewingInvoice.refunded_usd) > 0) && <OrderRefund
            key={`${activeAccountId}:${viewingInvoice.id}:${viewingInvoice.refunded_usd || 0}`}
            invoiceId={viewingInvoice.id}
            refunded={Number(viewingInvoice.refunded_usd) || 0}
            due={Number(viewingInvoice.refund_due_usd ?? Math.max(0, Number(viewingInvoice.payment?.paid_usd || 0) - Number(viewingInvoice.refunded_usd || 0)))}
            onChanged={() => { void refreshViewedInvoice(); }}
          />}
        </section>

        <section className={`border-t border-tea-border pt-4 ${claimsOf(viewingInvoice) > 0 ? 'mt-6' : 'mb-6'}`}>
          <h3 className={`${CAPS} pb-1.5 text-tea-text-sec`}>Items</h3>
          <ul>
            {viewingInvoice.items?.map((item, i) => (
              <SheetLine
                key={i}
                name={item.product_id ? (
                  <Button variant="plain" type="button" title="Open in Stock"
                    onClick={() => { setViewingInvoice(null); navigate(`/admin/stock?panel=${encodeURIComponent(item.product_id ?? '')}`); }}
                    className="group/item inline-flex items-baseline gap-1 text-left hover:text-tea-gold-lt focus:outline-none focus-visible:text-tea-gold-lt">
                    {item.custom_name || item.given_name || item.product_name || 'Unknown'}
                    <ArrowUpRight aria-hidden className="h-3 w-3 shrink-0 self-center text-tea-text-dim group-hover/item:text-tea-gold-lt" />
                  </Button>
                ) : (item.custom_name || item.given_name || 'Custom Item')}
                amount={<>{item.quantity}{item.quantity_unit === 'unit' || (!item.quantity_unit && item.product?.type === 'Teaware') ? ' pieces' : 'g'}</>}
                figure={<span className="num text-ui-12 tabular-nums text-tea-text-sec">@ {item.price_at_sale} USD</span>}
                under={(item.product_name && item.product_id) || !item.product_id ? (
                  <>
                    {item.product_name && item.product_id && <span>{item.product_name}</span>}
                    {!item.product_id && (linkState?.itemIndex === i ? (
                      <span className="relative block w-full">
                        <input
                          autoFocus
                          type="text"
                          value={linkState.query}
                          onChange={e => setLinkState(s => s ? { ...s, query: e.target.value } : null)}
                          placeholder="Search inventory…"
                          className="w-full bg-tea-bg border border-tea-border rounded-md px-2 py-1 text-xs text-tea-text outline-none focus:border-tea-gold/50 transition-colors"
                        />
                        {linkSuggestions.length > 0 && (
                          <span className="absolute top-full left-0 right-0 mt-0.5 block bg-tea-elevated border border-tea-border rounded-md shadow-lg z-10 max-h-32 overflow-y-auto custom-scrollbar">
                            {linkSuggestions.map((p) => (
                              <Button
                                variant="plain"
                                key={p.id}
                                onMouseDown={() => handleLinkProduct(p)}
                                className="w-full text-left px-3 py-1.5 text-xs hover:bg-tea-surface transition-colors flex justify-between"
                              >
                                <span className="text-tea-text truncate">{p.givenName || p.productName}</span>
                                <span className="text-tea-text-dim shrink-0 ml-2">{p.stockGrams}g</span>
                              </Button>
                            ))}
                          </span>
                        )}
                        <Button variant="plain" aria-label="Stop linking" onClick={() => setLinkState(null)} className="tap-target absolute -top-1 -right-1 text-tea-text-sec hover:text-tea-text">
                          <X size={10} />
                        </Button>
                      </span>
                    ) : (
                      <ActionWord strong className="!min-h-0 py-1" onClick={() => setLinkState({ itemIndex: i, query: item.custom_name || item.given_name || '' })}>
                        Link to inventory
                      </ActionWord>
                    ))}
                  </>
                ) : undefined}
              />
            ))}
          </ul>
          {viewingInvoice.status !== 'Void' && <InvoiceStockPlaces invoiceId={viewingInvoice.id} className="mt-3 border-t border-tea-border pt-3" />}
          <p className="flex flex-wrap items-baseline justify-end gap-x-3 pt-3">
            <span className={`${CAPS} text-tea-text-sec`}>Total (Shipping included)</span>
            <span className="num text-ui-20 font-medium tabular-nums text-tea-text">
              ${((viewingInvoice.items || []).reduce((sum, item) => sum + (item.quantity * item.price_at_sale), 0) + (Number(viewingInvoice.shipping_cost_usd) || 0)).toFixed(2)} USD
            </span>
          </p>
        </section>
      </div>

      {viewingInvoice.status !== 'Void' && viewingInvoice.status !== 'Draft' && (
        <SheetSection>
          <OrderPayLink
            payment={viewingInvoice.payment}
            invoiceNumber={viewingInvoice.invoice_number}
            customerWhatsapp={viewingInvoice.customer_whatsapp ?? null}
            layout="block"
          />
        </SheetSection>
      )}

      <SheetSection>
        <OrderShipping key={viewingInvoice.id} order={viewingInvoice} onChanged={() => refreshViewedInvoice(true)} />
      </SheetSection>

      {viewingInvoice.status !== 'Void' && <SendRecordPanel kind="invoice" id={viewingInvoice.id} shippingQuoteRevision={viewingInvoice.shipping_quote_revision} plain className="mt-6" />}

      {/* Notes */}
      {viewingInvoice.notes && (
        <SheetSection label="Notes">
          <p className="whitespace-pre-wrap font-body text-ui-13 italic leading-relaxed text-tea-text">{viewingInvoice.notes}</p>
        </SheetSection>
      )}

      {/* Source Event */}
      {viewingInvoice.source_event_title && (
        <SheetSection label="Source Event">
          <Button
            variant="plain"
            onClick={() => { setViewingInvoice(null); navigate(viewingInvoice.source_event_id ? `/admin/events/${encodeURIComponent(viewingInvoice.source_event_id)}` : `/admin/events?search=${encodeURIComponent(viewingInvoice.source_event_title ?? '')}`); }}
            className="text-left font-display text-ui-17 text-tea-text hover:text-tea-gold-lt transition-colors"
          >
            {viewingInvoice.source_event_title}
          </Button>
        </SheetSection>
      )}

      {/* From collection */}
      {viewingInvoice.source_collection_id && (
        <SheetSection label="From collection">
          <p className={`${NOTE} text-ui-13`}>From a shared collection</p>
        </SheetSection>
      )}

      {/* Timeline */}
      {invoiceTimeline.length > 0 && (
        <SheetSection label="Activity">
          <ul className="space-y-1.5">
            {invoiceTimeline.map((log, i) => (
              <li key={log.id || i} className="flex flex-wrap items-baseline gap-x-3">
                <span className="num shrink-0 whitespace-nowrap text-ui-11 tabular-nums text-tea-text-dim sm:w-[150px]">{stampMoment(log.created_at)}</span>
                <span className="order-last min-w-0 basis-full break-words font-body text-ui-13 text-tea-text sm:order-none sm:flex-1 sm:basis-0"><span className={`${MICRO} pr-2 text-tea-text-sec`}>{log.action}</span>{log.details}</span>
                {log.user_email && <span className="ml-auto font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec sm:ml-0">{log.user_email}</span>}
              </li>
            ))}
          </ul>
        </SheetSection>
      )}

      <details className="mt-6 border-t border-tea-border pt-2">
        <summary className={`tap-target cursor-pointer ${CAPS} text-tea-text-sec`}>Order history and attribution</summary>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-3 text-ui-13 text-tea-text-sec">
          <div><dt>Created</dt><dd>{stampMoment(viewingInvoice.created_at)}</dd></div>
          {viewingInvoice.payment_date && <div><dt>Paid at</dt><dd>{stampMoment(viewingInvoice.payment_date)}</dd></div>}
          <div><dt>Stock</dt><dd>{stockLabel(viewingInvoice)}</dd></div>
        </dl>
        {activeAccountId && <OrderAttribution invoiceId={viewingInvoice.id} accountId={activeAccountId} />}
      </details>

      <SheetFoot>
        {/* WhatsApp status notification, available for Pending/Filled orders with phone */}
        {viewingInvoice.customer_whatsapp && viewingInvoice.status !== 'Void' && (
          <ActionWord
            onClick={() => {
              const customerPhone = viewingInvoice.customer_whatsapp;
              if (!customerPhone) return;
              const items = (viewingInvoice.items || []).map((it) => ({
                name: it.custom_name || it.product?.givenName || it.product_name || 'Item',
                quantity: it.quantity,
                unit: it.product?.type === 'Teaware' ? 'u' : 'g',
                price: '', total: '',
              }));
              const total = ((viewingInvoice.items || []).reduce((sum, it) => sum + (it.quantity * it.price_at_sale), 0) + (Number(viewingInvoice.shipping_cost_usd) || 0)).toFixed(2);
              openWhatsAppStatus(customerPhone, {
                status: viewingInvoice.status === 'Filled' ? 'filled' : 'confirmed',
                ref: viewingInvoice.invoice_number,
                customerName: viewingInvoice.customer_name,
                items,
                total: `$${total} USD`,
                payUrl: viewingInvoice.payment?.short_url ?? viewingInvoice.payment?.pay_url ?? undefined,
              });
            }}
          >
            Notify Customer via WhatsApp
          </ActionWord>
        )}

        {/* Copy draft link, pre-fills QuickInvoiceModal with this order's items */}
        {viewingInvoice.items && viewingInvoice.items.length > 0 && (
          <ActionWord
            onClick={() => {
              const param = buildQuickInvoiceDraftParam({
                customerName: viewingInvoice.customer_name || undefined,
                items: (viewingInvoice.items || []).map((it) => ({
                  name: it.custom_name || it.given_name || it.product_name || 'Item',
                  quantity: it.quantity,
                  unit: it.product?.type === 'Teaware' ? 'pcs' as const : 'g' as const,
                  productId: it.product_id || undefined,
                  price: it.price_at_sale,
                })),
              });
              const url = `${window.location.origin}/admin/orders?draft=${param}`;
              navigator.clipboard.writeText(url).then(() => {
                showToast('Draft link copied.', 'success');
              });
            }}
          >
            Copy draft link
          </ActionWord>
        )}
        {viewingInvoice.status !== 'Draft' && viewingInvoice.status !== 'Void' && <ActionWord onClick={() => setEditInvoice(viewingInvoice)}>Edit invoice</ActionWord>}
        {viewingInvoice.status === 'Pending' && viewingInvoice.payment_status === 'unpaid' && !viewingInvoice.inventory_deducted && <ActionWord onClick={() => setSplitInvoice(viewingInvoice)}>Split order</ActionWord>}
        {viewingInvoice.status !== 'Void' && viewingInvoice.status !== 'Filled' && <ActionWord className="ml-auto" onClick={() => setConfirmState({ type: 'void', invoice: viewingInvoice })}>Void Order</ActionWord>}
        {viewingInvoice.status === 'Void' && <ActionWord className="ml-auto" onClick={() => setConfirmState({ type: 'delete', invoice: viewingInvoice })}>Delete record</ActionWord>}
      </SheetFoot>
    </Sheet>
  ) : null;

  const row = (order: DbOrder) => {
    const isPending = order.status === 'Pending';
    const isVoid = order.status === 'Void';
    const total = (Number(order.computed_total) || 0) + (Number(order.shipping_cost_usd) || 0);
    const daysAge = isPending ? getDaysAge(order.created_at) : 0;
    const claims = claimsOf(order);
    const isOpen = invoiceParam === order.id;
    const words = [
      orderStatusLabel(order),
      isVoid ? null : stockLabel(order),
      Number(order.shipping_cost_usd) > 0 ? `+$${Number(order.shipping_cost_usd).toFixed(0)} ship` : null,
      isPending && daysAge >= 7 ? `${daysAge}d` : null,
      order.display_currency && order.display_currency !== 'USD' ? order.display_currency : null,
    ].filter(Boolean) as string[];
    return (
      <IndexRow
        key={order.id}
        word={order.status}
        caption={new Date(order.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        ground={ORDER_GROUND[order.status] ?? 'Oolong'}
        name={order.customer_name || 'No name'}
        after={order.invoice_number}
        afterIsFigure
        note={words.map((word, index) => <React.Fragment key={word}>{index > 0 && <Dot />}{word}</React.Fragment>)}
        figure={<Figure>${total.toFixed(2)}</Figure>}
        state={isVoid ? <Settled dim>Void</Settled>
          : claims > 0 ? <span title={claims === 1 ? 'The customer reported one payment. It is not confirmed yet.' : `The customer reported ${claims} payments. They are not confirmed yet.`}><Waits>Awaiting confirmation</Waits></span>
          : order.payment_status === 'paid' ? <Settled>{paymentLabel(order)}</Settled> : <Waits>{paymentLabel(order)}</Waits>}
        aside={(order.source_event_title || order.notes || order.payment) ? (
          <>
            <OrderPayRecipientLine payment={order.payment} className="!inline text-ui-11" />
            {order.source_event_title && (
              <Button
                variant="plain"
                onClick={() => navigate(order.source_event_id ? `/admin/events/${encodeURIComponent(order.source_event_id)}` : `/admin/events?search=${encodeURIComponent(order.source_event_title ?? '')}`)}
                className={`${MICRO} text-tea-text-sec hover:text-tea-gold-lt transition-colors`}
                title={`Attributed to: ${order.source_event_title}`}
              >{order.source_event_title}</Button>
            )}
            {order.notes && <span className="text-tea-text-dim" title={order.notes}><StickyNote size={10} aria-label="Has a note" /></span>}
          </>
        ) : undefined}
        onToggle={() => toggleInvoice(order)}
        open={isOpen}
        dim={isVoid}
      >
        {/* One sheet, placed by the width of the screen: under its row here, beside the index on a wide one. */}
        {isOpen && !isWide && sheet && <SheetSlot host={sheetHost} className="relative mx-3 mb-4 mt-1" />}
      </IndexRow>
    );
  };

  const STATUS_TABS: { id: StatusFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: orders.length },
    { id: 'Draft', label: 'Draft', count: summary.draft },
    { id: 'Pending', label: 'Pending', count: summary.pending },
    { id: 'Filled', label: 'Filled', count: summary.filled },
    { id: 'Void', label: 'Void', count: summary.voided },
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden bg-tea-bg">
      <div className="flex-1 overflow-auto custom-scrollbar bg-tea-bg">
        <div className="mx-auto w-full max-w-6xl px-4 pb-nav-gap md:px-6">

          {/* The bar: the pipeline as words with counts, then what the page can do */}
          <div className="flex flex-wrap items-center gap-x-5 border-b border-tea-border">
            <div className="basis-full lg:basis-auto">
              <CapsTabs ariaLabel="Orders by status" active={statusFilter} onChange={id => setStatusFilter(id as StatusFilter)} tabs={STATUS_TABS} />
            </div>
            {summary.filledTotal > 0 && (
              <span className="hidden items-baseline gap-2 md:flex">
                <span className={`${CAPS} text-tea-text-sec`}>Revenue:</span>
                <span className="num text-ui-14 font-medium tabular-nums text-tea-text">${summary.filledTotal.toFixed(0)}</span>
              </span>
            )}
            <span className="flex items-center gap-x-5 lg:ml-auto">
              <ActionWord onClick={() => navigate('/admin/sent')}>Sent</ActionWord>
              <ActionWord onClick={() => setShowSettlements(true)}>Settlements</ActionWord>
            </span>
            <BoxAction className="ml-auto lg:order-last lg:ml-0" onClick={() => setShowQuickInvoice(true)}><Plus size={11} /> Invoice</BoxAction>
            <label className="flex min-h-tap basis-full items-center gap-2 border-t border-tea-border lg:max-w-[220px] lg:basis-auto lg:border-t-0">
              <Search aria-hidden className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" />
              <input
                type="search"
                placeholder="Search orders..."
                aria-label="Search orders"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent font-body text-ui-14 text-tea-text outline-none placeholder:text-tea-text-sec"
              />
            </label>
          </div>

          <Book sheet={isWide && sheet ? <SheetSlot host={sheetHost} /> : null}>
            {sheetHost && sheet && createPortal(sheet, sheetHost)}
            <IndexFrame className="mt-6">
              {filteredOrders.length === 0 ? (
                <li className="flex flex-col items-center gap-2 px-3 py-12 text-center">
                  <span className={`${NOTE} text-ui-14`}>{search || statusFilter !== 'all' ? 'Nothing matched, try different words.' : 'No orders yet.'}</span>
                  {(search || statusFilter !== 'all') && (
                    <ActionWord strong onClick={() => { setSearch(''); setStatusFilter('all'); }}>Clear filters</ActionWord>
                  )}
                </li>
              ) : (
                <>
                  {awaiting.length > 0 && <SubHead small title="Awaiting confirmation" count={awaiting.length} />}
                  {awaiting.map(row)}
                  {awaiting.length > 0 && rest.length > 0 && <SubHead small title={STATUS_TABS.find(tab => tab.id === statusFilter)?.label ?? 'All'} />}
                  {rest.map(row)}
                </>
              )}
              {orders.length >= pageSize && (
                <li className="flex justify-center border-t border-tea-border px-3">
                  <ActionWord onClick={() => setPageSize(prev => prev + 50)}>Load more</ActionWord>
                </li>
              )}
            </IndexFrame>
          </Book>
        </div>
      </div>

      {/* CONFIRM MODAL */}
      <ConfirmModal
        isOpen={!!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
        isLoading={confirmLoading}
        title={
          confirmState?.type === 'ship' ? `Ship ${confirmState.invoice?.invoice_number}?`
          : confirmState?.type === 'no-charge-ship' ? `Fulfill no-charge order ${confirmState.invoice?.invoice_number}?`
          : confirmState?.type === 'void' ? `Cancel ${confirmState?.invoice?.invoice_number}?`
          : confirmState?.type === 'accept-unpriced' ? `Send ${confirmState.invoice?.invoice_number} with nothing charged?`
          : confirmState?.type === 'taken-by-hand' ? `${confirmState.invoice?.invoice_number}: stock already taken out?`
          : `Delete ${confirmState?.invoice?.invoice_number}?`
        }
        description={
          confirmState?.type === 'ship' ? 'This marks the paid order shipped. Stock was deducted when payment was confirmed.'
          : confirmState?.type === 'no-charge-ship' ? 'Review the stock impact below. Shipping this no-charge order deducts stock once and records the shipment.'
          : confirmState?.type === 'void' ? (confirmState.invoice.payment_status === 'paid' || confirmState.invoice.payment_status === 'partial' ? 'This cancels the unshipped order, restores deducted stock and records the refund due. Confirmed payments stay in the history.' : 'This cancels the unpaid order and releases its stock hold.')
          : confirmState?.type === 'accept-unpriced'
            ? 'The customer will be asked for nothing for these. Price them first if that is not what you meant.'
          : confirmState?.type === 'taken-by-hand'
            ? 'You already counted these teas and pieces out of Stock yourself. The order is settled as paid and ready to mark handed over, and no stock is taken again.'
          : 'This will soft-delete this voided invoice. It can be recovered later.'
        }
        confirmLabel={
          confirmState?.type === 'ship' ? 'Mark Shipped'
          : confirmState?.type === 'no-charge-ship' ? 'Fulfill & Deduct Stock'
          : confirmState?.type === 'void' ? 'Cancel Order'
          : confirmState?.type === 'accept-unpriced' ? 'Send anyway'
          : confirmState?.type === 'taken-by-hand' ? 'Settle without taking stock'
          : 'Delete'
        }
        variant={confirmState?.type === 'ship' || confirmState?.type === 'no-charge-ship' || confirmState?.type === 'accept-unpriced' || confirmState?.type === 'taken-by-hand' ? 'default' : 'destructive'}
      >
        {/* The lines that carry no price, by name */}
        {confirmState?.type === 'accept-unpriced' && !!confirmState.unpricedLines?.length && (
          <div className="bg-tea-surface border border-tea-border rounded-xl p-4">
            <h4 className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec mb-3">No price set</h4>
            <div className="space-y-2">
              {confirmState.unpricedLines.map((line, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span className="text-tea-text truncate mr-2">{line}</span>
                  <span className="num text-tea-text-sec shrink-0">0</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {confirmState?.type === 'no-charge-ship' && confirmState.stockImpact && <div className="bg-tea-surface border border-tea-border rounded-xl p-4">
          <h4 className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec mb-3">Stock impact</h4>
          <div className="space-y-2">{confirmState.stockImpact.map((item, index) => <div key={index} className="flex justify-between gap-3 text-ui-12"><span className="text-tea-text truncate">{item.name}</span><span className="num text-tea-text-sec shrink-0">{item.current}{item.unit} → {item.after}{item.unit}</span></div>)}</div>
          {confirmState.stockImpact.some(item => item.after < 0) && <p className="mt-3 text-ui-12 text-tea-text-sec">Some tea is short. The server will keep the order unshipped until stock is available.</p>}
        </div>}

      </ConfirmModal>

      {/* SPLIT ORDER MODAL */}
      <SplitOrderModal
        isOpen={!!splitInvoice}
        onClose={() => setSplitInvoice(null)}
        onSuccess={() => { refetch(); }}
        invoice={splitInvoice}
        showToast={showToast}
      />

      {/* EDIT ORDER MODAL */}
      <EditOrderModal
        isOpen={!!editInvoice}
        onClose={() => setEditInvoice(null)}
        onSuccess={() => { void refreshEditedInvoice(); }}
        invoice={editInvoice}
        showToast={showToast}
      />

      {/* QUICK INVOICE MODAL */}
      <QuickInvoiceModal
        isOpen={showQuickInvoice}
        onClose={() => {
          setShowQuickInvoice(false);
          setQuickInvoicePrefill(null);
        }}
        onSuccess={() => {
          setQuickInvoicePrefill(null);
          refetch();
        }}
        products={products}
        showToast={showToast}
        prefill={quickInvoicePrefill ?? undefined}
      />
    </div>
  );
};
