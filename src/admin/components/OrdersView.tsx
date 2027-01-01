import React, { useState, useMemo, useEffect, useRef } from 'react';
import { stampMoment } from '../../lib/serverStamp';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OrderRefund } from './OrderRefund';
import { api, AUTH_TOKEN_CHANGED_EVENT, isTokenScopedToAccount } from '../../lib/api';
import type { InvoiceWithItems, Product } from '../types';
import { openWhatsAppStatus, buildQuickInvoiceDraftParam } from '../../lib/whatsapp';
import { ArrowUpRight, Loader2, Search, X, Plus, StickyNote, Check } from 'lucide-react';
import { useProducts } from '../hooks/useAdminData';
import { useToast } from './Toast';
import { ConfirmModal } from './ConfirmModal';
import { SplitOrderModal } from './SplitOrderModal';
import { EditOrderModal } from './EditOrderModal';
import { StockPickDialog } from './StockPickDialog';
import { anyProduct } from './stockPickTeas';
import { usePickStep } from '../../components/shared/TeaPickDialog';
import type { PickTea } from '../../components/shared/teaPick';
import { useInputParam, useStepParam } from '../../hooks/useStepParam';
import { sendsApi } from '../../lib/sendsApi';
import { QuickInvoiceModal } from './QuickInvoiceModal';
import { Button } from '../../components/shared/Button';
import { OrderAttribution } from './OrderAttribution';
import { OrderPayLink } from './OrderPayLink';
import { OrderPaymentsPanel } from './OrderPayments';
import { useAppStore } from '../../lib/store';
import { SettlementLedger } from './SettlementLedger';
import { OrderShipping } from './OrderShipping';
import { BaliOrderPanel } from './BaliOrderPanel';
import { baliLinePrice, baliReceipt } from '../../lib/baliReceipt';
import { formatRupiah } from '../../lib/baliOrder';
import { baliLineName, canCancelBali, goSendTracking } from './baliSale';
import { SendRecordPanel } from './SendRecordPanel';
import { SendActions } from './SendSheet';
import { SendNextMove } from './SendNextMove';
import { SentLinks } from './SentLinks';
import { canRemove, copiesOf, earlierViews, keyOf, sentDay } from './sendStates';
import { canShip, canShipNoChargeOrder, isQuoteDraft, orderPlace, orderTotal, orderWords, quoteAcceptance, salesTotal, sendFromOrder, type OrderPlace } from './orderRows';
import { MarkPaidButton } from '../../components/shared/MarkPaidButton';
import { WriteToBuyer } from '../../components/shared/WriteToBuyer';
import { firstName } from '../../components/people/profileFormat';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { Book, Figure, IndexFrame, IndexRow, Settled, SheetSlot, SubHead, useIsWide, useSheetHost } from './IndexRow';
import { ActionWord, BoxAction, Sheet, SheetFold, SheetLine, SheetSection } from './Sheet';
import { Dot, MICRO, NOTE, Waits, usd } from './sendType';
import { InvoiceStockPlaces } from './inventory/InvoiceStockPlaces';

type Show = 'all' | OrderPlace | 'paid' | 'links';
const SHOWS: Show[] = ['all', 'draft', 'unpaid', 'ship', 'done', 'void', 'paid', 'links'];
const SHOW_WORD: Record<Show, string> = { all: 'All', draft: 'Draft', unpaid: 'Not paid', ship: 'To ship', done: 'Done', void: 'Void', paid: 'Paid', links: 'Links' };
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
  if (status === 'paid') return order.payment_method ? `Paid by ${order.payment_method}` : 'Paid';
  if (status === 'partial') return 'Part paid';
  return 'Not paid yet';
}

function stockLabel(order: Pick<DbOrder, 'inventory_deducted' | 'status' | 'stock_exception'>): string {
  if (order.status === 'Void') return 'Void';
  if (order.stock_exception) return 'Stock needs attention';
  return order.inventory_deducted ? 'Taken out when it was paid' : 'Comes out when it is paid';
}

function notificationLabel(order: DbOrder): string | null {
  if (order.bali || !order.source_inquiry_id || isQuoteDraft(order)) return null;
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
  buyer_received_at?: string | null;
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
const ORDERS_READ = 200;

interface ActivityLogEntry {
  id?: string;
  action: string;
  details?: string;
  user_email?: string;
  created_at: string;
}

/**
 * Sales > Orders: every invoice, and what each person did with it, in one list
 * (Adrian, 2026-12-23: "I will follow your recommendation"). It joins what were
 * two pages, Orders and Everything sent. The words over it say where an order
 * stands; Links holds the collection links that were sent.
 *
 * `headSlot` is the room beside the page's title: on a phone the page's few
 * actions go there, so only the tabs and these words stand before the first order.
 */
export const OrdersView: React.FC<{ headSlot?: HTMLElement | null }> = ({ headSlot }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const activeAccountId = useAppStore(state => state.activeAccountId);
  const [tokenRevision, setTokenRevision] = useState(0);
  const tokenScoped = isTokenScopedToAccount(activeAccountId);
  const [search, setSearch] = useInputParam('search');
  const [viewingInvoice, setViewingInvoice] = useState<DbOrder | null>(null);
  const [showParam, setShowParam] = useStepParam('show', 'all');
  const show: Show = SHOWS.includes(showParam as Show) ? showParam as Show : 'all';
  const setShow = (next: Show) => setShowParam(next === 'all' ? null : next, { refine: true }); // history: refine
  const [searchOpen, setSearchOpen] = useState(false);
  const [settlements, setSettlements] = useStepParam('settlements');
  // `?remove=<invoice id>` asks that invoice's delete question (Your Table, the pay link).
  // Named, so a question left in the address is never asked of the next invoice opened.
  const [removing, setRemoving] = useStepParam('remove');
  const { data: products = [] } = useProducts();
  const isWide = useIsWide();
  const sheetHost = useSheetHost();

  // Confirm modal state
  const [confirmState, setConfirmState] = useState<{
    type: 'ship' | 'no-charge-ship' | 'void' | 'delete' | 'accept-unpriced' | 'taken-by-hand';
    invoice: DbOrder;
    tracking?: string;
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
  const [recordingSale, setRecordingSale] = useState(false);
  const [quickInvoicePrefill, setQuickInvoicePrefill] = useState<QuickInvoiceUrlPrefill | null>(null);

  useEffect(() => {
    const draftParam = searchParams.get('draft');
    if (searchParams.get('qi') === '1' || draftParam) {
      const prefill = parseQuickInvoiceDraft(draftParam);
      setQuickInvoicePrefill(prefill);
      if (draftParam && !prefill) showToast('Could not read invoice draft link.', 'error');
      setRecordingSale(searchParams.get('sale') === '1');
      setShowQuickInvoice(true);
      setSearchParams(prev => {
        const n = new URLSearchParams(prev);
        n.delete('qi');
        n.delete('draft');
        n.delete('sale');
        return n;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams, showToast]);
  // The custom line being tied to a Stock tea; the list itself is a step (`link_tea`).
  const [linkingLine, setLinkingLine] = useState<number | null>(null);
  const linking = usePickStep('link_tea');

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

  const [pageSize, setPageSize] = useState(ORDERS_READ);
  const ordersQuery = useQuery<DbOrder[]>({
    queryKey: ['orders', activeAccountId, tokenRevision, pageSize],
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: query => query.state.data?.some(order => order.bali) ? 'always' : false,
    enabled: tokenScoped,
    queryFn: async () => {
      const requestAccount = activeAccountId;
      // The server hands over at most ORDERS_READ at once, so a longer list is read in turns.
      const result: DbOrder[] = [];
      for (let offset = 0; offset < pageSize; offset += ORDERS_READ) {
        const turn = await api.invoices.list(ORDERS_READ, offset) as DbOrder[];
        if (!Array.isArray(turn)) break;
        result.push(...turn);
        if (turn.length < ORDERS_READ) break;
      }
      if (useAppStore.getState().activeAccountId !== requestAccount || !isTokenScopedToAccount(requestAccount)) {
        throw new Error('Account scope changed');
      }
      return result;
    }
  });
  const orders = tokenScoped ? ordersQuery.data || [] : [];
  const editCandidate = editId
    ? orders.find(order => order.id === editId) ?? (viewingInvoice?.id === editId ? viewingInvoice : null)
    : null;
  const editInvoice = editCandidate?.bali ? null : editCandidate;
  const setEditInvoice = (order: DbOrder | null) => setEditId(order ? order.id : null);
  const closeInvoice = () => {
    setViewingInvoice(null);
    setInvoiceTimeline([]);
    openingInvoice.current = null;
    if (invoiceParam) setInvoiceParam(null);
  };
  const isLoading = !tokenScoped || ordersQuery.isPending;
  // What each person did with their invoice, and the collection links.
  const sendsQuery = useQuery({
    queryKey: ['sends', 'invoice', activeAccountId, tokenRevision],
    queryFn: () => sendsApi.list({ kind: 'invoice', limit: 200 }),
    staleTime: 30_000,
    enabled: tokenScoped,
  });
  const linksQuery = useQuery({
    queryKey: ['sends', 'collection', activeAccountId, tokenRevision, show === 'links' ? search : ''],
    queryFn: () => sendsApi.list({ kind: 'collection', q: search || undefined, limit: 200 }),
    staleTime: 30_000,
    enabled: tokenScoped && show === 'links',
  });
  const sends = useMemo(() => (tokenScoped && Array.isArray(sendsQuery.data?.sends) ? sendsQuery.data.sends : []), [tokenScoped, sendsQuery.data]);
  const sendById = useMemo(() => new Map(sends.map(send => [send.id, send])), [sends]);
  const copies = useMemo(() => copiesOf(sends), [sends]);
  const refetch = ordersQuery.refetch;

  const counts = useMemo(() => {
    const at: Record<OrderPlace, number> = { draft: 0, unpaid: 0, ship: 0, done: 0, void: 0 };
    for (const order of orders) at[orderPlace(order)] += 1;
    return at;
  }, [orders]);

  const words = search.trim().toLowerCase();
  const filteredOrders = orders.filter(order => {
    const place = orderPlace(order);
    if (show === 'paid' ? order.payment_status !== 'paid' || place === 'void' : show !== 'all' && show !== 'links' && place !== show) return false;
    if (!words) return true;
    // The invoice id is matched exactly as well as by name or number: an
    // inquiry that has already been converted knows only the id of the order
    // it became, and "open that order" has to land on it.
    if (order.id?.toLowerCase() === words) return true;
    if (order.bali && order.website_order_reference?.toLowerCase().includes(words)) return true;
    return order.customer_name?.toLowerCase().includes(words) || order.invoice_number?.toLowerCase().includes(words);
  });
  const claimsOf = (order: DbOrder) => Number(order.payment?.claims_pending) || 0;
  // A payment the buyer reported waits on a confirmation, so those orders lead the list.
  const awaiting = filteredOrders.filter(order => order.status !== 'Void' && claimsOf(order) > 0);
  const rest = awaiting.length > 0 ? filteredOrders.filter(order => !awaiting.includes(order)) : filteredOrders;
  // Beside the list one order is always written out: the opened one, or the first until one is opened.
  const besideId = isWide && show !== 'links' && !settlements ? (awaiting[0] ?? rest[0])?.id ?? '' : '';
  const shownId = invoiceParam || besideId;

  const handleView = async (invoice: DbOrder) => {
    const requestAccount = activeAccountId;
    const requestIsCurrent = () => useAppStore.getState().activeAccountId === requestAccount && isTokenScopedToAccount(requestAccount);
    if (!requestIsCurrent()) return;
    try {
      const answer = await api.invoices.getItems(invoice.id);
      // The first order opens by itself now, so an odd answer must not take the page down.
      const items = Array.isArray(answer) ? answer : [];
      if (!requestIsCurrent()) return;
      // Closed (or Back pressed) while the lines were loading: stay closed.
      if (openingInvoice.current !== invoice.id) return;
      setViewingInvoice({ ...invoice, items });
      if (invoice.bali) { setInvoiceTimeline([]); return; }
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
    if (!shownId) {
      openingInvoice.current = null;
      if (viewingInvoice) { setViewingInvoice(null); setInvoiceTimeline([]); }
      return;
    }
    if (viewingInvoice?.id === shownId || openingInvoice.current === shownId) return;
    const order = orders.find(candidate => candidate.id === shownId);
    if (!order) {
      return;
    }
    openingInvoice.current = shownId;
    void handleView(order);
  }, [shownId, orders]);
  // Money or a parcel recorded from a row changes the list; the open order says the same.
  useEffect(() => {
    setViewingInvoice(prev => {
      const fresh = prev && orders.find(order => order.id === prev.id);
      return prev && fresh ? { ...prev, ...fresh, items: prev.items } : prev;
    });
  }, [ordersQuery.data]);

  // Sales opens a specific order when the seller follows a link from Your Table.
  useEffect(() => {
    if (!isWide && viewingInvoice?.bali && viewingInvoice.id === invoiceParam && sheetHost?.isConnected) {
      sheetHost.scrollIntoView({ block: 'start' });
    }
  }, [isWide, invoiceParam, sheetHost, viewingInvoice?.id, viewingInvoice?.bali?.state]);

  const refreshViewedInvoice = async (requireFresh = false) => {
    const result = await refetch();
    if (result.isError && requireFresh) throw new Error('Could not refresh order balance');
    if (viewingInvoice?.bali && openingInvoice.current === viewingInvoice.id) {
      const latest = result.data?.find(order => order.id === viewingInvoice.id);
      if (!latest && requireFresh) throw new Error('Could not refresh local order');
      // An accepted draft or paid order leaves the current filter. Keep its next action on screen.
      if (latest && orderPlace(latest) !== orderPlace(viewingInvoice)) {
        setInvoiceParam(latest.id, { refine: true, drop: ['show'] });
      }
    }
    setViewingInvoice((prev) => {
      if (!prev) return prev;
      const fresh = (result.data || []).find((order) => order.id === prev.id);
      return fresh ? { ...prev, ...fresh, items: prev.items } : prev;
    });
  };

  const refreshEditedInvoice = async (id = editInvoice?.id) => {
    const result = await refetch();
    const updated = result.data?.find(order => order.id === id);
    if (updated && openingInvoice.current === id) await handleView(updated);
  };

  // Promote a Draft (e.g. created from a collection recipient's confirmed picks)
  // into a normal Pending order, so it can be edited and fulfilled.
  const acceptDraft = async (invoice: DbOrder, allowUnpriced = false) => {
    if (invoice.bali) return;
    const review = quoteAcceptance(invoice);
    if (isQuoteDraft(invoice) && (!review || invoice.id !== shownId || invoice.id !== viewingInvoice?.id)) return;
    try {
      const result = await api.invoices.update(invoice.id, {
        status: 'Pending',
        ...(review ? { expected_shipping_quote_revision: review.revision, expected_order_total_usd: review.total } : {}),
        ...(allowUnpriced ? { allow_unpriced_lines: true } : {}),
      });
      setViewingInvoice((prev) => prev?.id === invoice.id ? { ...prev, status: 'Pending' } : prev);
      setConfirmState(null);
      void refetch();
      if (review) {
        void queryClient.invalidateQueries({ queryKey: ['invoices-pending-summary'] });
        void queryClient.invalidateQueries({ queryKey: ['products'] });
        showToast(result?.idempotent
          ? `Order ${invoice.invoice_number} was already accepted. The original deadline still applies.`
          : `Order ${invoice.invoice_number} accepted. Stock held for 24 hours.`, 'success');
        return;
      }
      showToast(Number(invoice.computed_total) + Number(invoice.shipping_cost_usd || 0) === 0
        ? `No-charge order ${invoice.invoice_number} accepted. Review stock before shipping.`
        : `Order ${invoice.invoice_number} accepted. Review payment before shipping.`, 'success');
    } catch (err: any) {
      if (review && ['shipping_quote_changed', 'shipping_quote_required', 'invoice_edit_conflict', 'invoice_hold_expired'].includes(err?.data?.code)) {
        setConfirmState(null);
        if (err.data.code === 'invoice_edit_conflict') {
          // A line edit can change the total without changing the quote revision.
          await Promise.all([
            refreshEditedInvoice(invoice.id),
            queryClient.invalidateQueries({ queryKey: ['send-record', 'invoice', invoice.id] }),
          ]);
        } else await refreshViewedInvoice();
      }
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
        const tracking = goSendTracking(confirmState.invoice, confirmState.tracking);
        if (tracking) await api.rpc.shipInvoice(confirmState.invoice.id, tracking);
        else await api.rpc.shipInvoice(confirmState.invoice.id);
        showToast(confirmState.invoice.bali?.method === 'pickup' ? 'Order marked picked up.' : 'Order marked shipped.', 'success');
      } else if (confirmState.type === 'taken-by-hand') {
        await api.rpc.stockTakenByHand(confirmState.invoice.id);
        showToast('Settled. No stock taken again.', 'success');
        if (!confirmState.invoice.bali) await refreshViewedInvoice();
      } else if (confirmState.type === 'no-charge-ship') {
        await api.rpc.shipInvoice(confirmState.invoice.id);
        showToast('No-charge order shipped. Stock deducted.', 'success');
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else if (confirmState.type === 'void') {
        const result = await api.rpc.cancelInvoice(confirmState.invoice.id);
        showToast(result.refund_required ? 'Order cancelled. Refund needed. Payment record preserved.' : 'Order cancelled.', 'success');
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else if (confirmState.type === 'delete') {
        await api.invoices.delete(confirmState.invoice.id);
        showToast('Invoice deleted.', 'success');
      }
      if (confirmState.invoice.bali) {
        await refreshViewedInvoice();
        void queryClient.invalidateQueries({ queryKey: ['invoices-pending-summary'] });
        void queryClient.invalidateQueries({ queryKey: ['invoice-attribution', activeAccountId, confirmState.invoice.id] });
        void queryClient.invalidateQueries({ queryKey: ['panel-invoice-counts'] });
        void queryClient.invalidateQueries({ queryKey: ['panel-attention'] });
        void queryClient.invalidateQueries({ queryKey: ['invoice-row', confirmState.invoice.id] });
      } else void refetch();
      queryClient.invalidateQueries({ queryKey: ['sends'] });
      queryClient.invalidateQueries({ queryKey: ['send-record', 'invoice', confirmState.invoice.id] });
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

  const handleLinkProduct = async (tea: PickTea) => {
    const product = products.find(one => one.id === tea.id);
    if (!viewingInvoice || linkingLine === null || !product) return;
    const targetItem = (viewingInvoice.items || [])[linkingLine];
    if (!targetItem?.id) return;
    try {
      const result = await api.rpc.linkLineItem(viewingInvoice.id, targetItem.id, product.id);
      const updatedItems = (viewingInvoice.items || []).map((item, idx) => {
        if (idx !== linkingLine) return item;
        return { ...item, product_id: product.id, given_name: product.givenName, product_name: product.productName, custom_name: null };
      });
      setViewingInvoice((prev) => prev ? { ...prev, items: updatedItems } : null);
      setLinkingLine(null);
      const msg = result?.inventory_deducted ? 'Item linked & stock deducted.' : 'Item linked to inventory.';
      showToast(msg, 'success');
      queryClient.invalidateQueries({ queryKey: ['products'] });
    } catch (err: any) {
      showToast(`Could not link item to product: ${err.message}`, 'error');
    }
  };

  /** Void and take away an invoice with no money on it, in one question. */
  const removeInvoice = async (order: DbOrder) => {
    try {
      if (order.status !== 'Void') await api.rpc.cancelInvoice(order.id);
      await api.invoices.delete(order.id);
      showToast(`${order.invoice_number} is deleted.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['sends'] });
      setViewingInvoice(null);
      openingInvoice.current = null;
      // One write for both steps: two in a tick would each undo the other.
      setSearchParams(current => {
        const next = new URLSearchParams(current);
        next.delete('invoice');
        next.delete('remove');
        return next;
      });
      void refetch();
      return;
    } catch (err) {
      showToast(`Could not delete ${order.invoice_number}${err instanceof Error && err.message ? `: ${err.message}` : '.'}`, 'error');
    }
    setRemoving(null);
    void refetch();
  };

  if (settlements) return (
    <div className="h-full min-w-0 overflow-auto bg-tea-bg pb-nav">
      <div className="sticky top-0 z-sticky border-b border-tea-border bg-tea-bg/90 px-4 py-2 backdrop-blur-md md:px-6">
        <div className="mx-auto flex min-h-tap w-full max-w-5xl items-center">
          <button type="button" onClick={() => setSettlements(null)} className="tap-target text-ui-12 font-medium text-tea-text-sec hover:text-tea-text active:scale-[0.98]">Back to orders</button>
        </div>
      </div>
      <SettlementLedger />
    </div>
  );

  if (isLoading) return <div className="p-12 text-center text-tea-text-sec font-serif italic"><Loader2 className="animate-spin inline" /></div>;

  const toggleInvoice = (order: DbOrder) => {
    // Pressing the open one closes it; one that is still loading stays on its way open.
    if (invoiceParam === order.id && viewingInvoice?.id === order.id) closeInvoice(); else setInvoiceParam(order.id);
  };
  const openCustomer = (order: DbOrder) => {
    navigate(order.customer_id
      ? `/admin/people/${order.customer_id}`
      : `/admin/people?search=${encodeURIComponent(order.customer_name || '')}`);
  };

  const shipButton = (order: DbOrder, variant: 'primary' | 'secondary' | 'quiet') => (
    <Button size="sm" variant={variant} icon={<Check size={15} />}
      onClick={() => { if (canShip(order)) openShipConfirm(order); else if (canShipNoChargeOrder(order)) void openNoChargeShipConfirm(order); }}>
      {order.bali?.method === 'pickup' ? 'Mark picked up' : 'Mark shipped'}
    </Button>
  );

  // The open order as the send it is: what both share, copying its link, opening it, deleting it.
  const viewedSend = viewingInvoice && sendFromOrder(viewingInvoice, sendById.get(viewingInvoice.id));
  const unlinked = (viewingInvoice?.items ?? []).some(item => !item.product_id);
  const viewedWords = viewingInvoice ? orderWords(viewingInvoice, sendById.get(viewingInvoice.id) ?? null) : [];
  const quoteDraft = viewingInvoice && isQuoteDraft(viewingInvoice);
  const bali = viewingInvoice?.bali;

  const sheet = viewingInvoice && viewedSend && ((!quoteDraft && !bali) || viewingInvoice.id === shownId) ? (
    <Sheet
      label="Order details"
      kind="Invoice"
      refText={
        <span className="relative block pr-12 lg:pr-0">
          <span className="[overflow-wrap:anywhere]">{viewingInvoice.invoice_number}</span>
          <ActionWord className="absolute -right-4 top-1/2 min-w-tap -translate-y-1/2 justify-center lg:hidden" aria-label="Close" onClick={closeInvoice}><X size={18} /></ActionWord>
        </span>
      }
      refIsFigure
      title={viewingInvoice.customer_name || 'No name'}
      titleLink={{ title: 'Open their page', onClick: () => openCustomer(viewingInvoice) }}
      sub={[
        sentDay(viewingInvoice.created_at, true),
        `${viewedSend.teas} ${viewedSend.teas === 1 ? 'tea' : 'teas'}`,
        ...viewedWords,
        !bali && viewingInvoice.display_currency && viewingInvoice.display_currency !== 'USD' ? `shown in ${viewingInvoice.display_currency}` : null,
        viewingInvoice.website_order_reference ? `Website order ${viewingInvoice.website_order_reference}` : null,
      ].filter(Boolean).map((word, index) => <React.Fragment key={index}>{index > 0 && <Dot />}{word}</React.Fragment>)}
    >
      {(viewingInvoice.source_inquiry_id || viewingInvoice.buyer_email) && viewingInvoice.customer_name && viewingInvoice.status !== 'Void' && (
        <div className="-ml-2 mt-2">
          <WriteToBuyer name={firstName(viewingInvoice.customer_name)} whatsapp={viewingInvoice.customer_whatsapp} email={viewingInvoice.buyer_email} orderRef={viewingInvoice.invoice_number} />
        </div>
      )}

      {bali && <BaliOrderPanel
        key={`${activeAccountId}:${viewingInvoice.id}:${bali.revision}:${bali.state}:${claimsOf(viewingInvoice)}`}
        order={{ ...viewingInvoice, bali }}
        onChanged={() => refreshViewedInvoice(true)}
        handoff={canShip(viewingInvoice) ? shipButton(viewingInvoice, 'primary') : null}
      />}
      {quoteDraft && (
        <SheetSection label="Shipping" trailing={viewingInvoice.computed_total != null && <Figure>Subtotal {usd(viewingInvoice.computed_total)}</Figure>}>
          <OrderShipping key={viewingInvoice.id} order={viewingInvoice}
            focusQuote={invoiceParam === viewingInvoice.id}
            onChanged={async () => {
              await refreshViewedInvoice(true);
              void queryClient.invalidateQueries({ queryKey: ['invoices-pending-summary'] });
            }}
            onAccept={() => acceptDraft(viewingInvoice)} />
        </SheetSection>
      )}

      {notificationLabel(viewingInvoice) && <p role="status" className={`${NOTE} mt-2 text-ui-13`}>{notificationLabel(viewingInvoice)}</p>}

      {viewingInvoice.stock_exception && viewingInvoice.payment_status === 'paid' && (!bali || viewingInvoice.status === 'Pending') && (
        <div role="alert" className="mt-5 space-y-2 rounded-md bg-tea-bg px-4 py-3">
          <p className="text-ui-14 text-tea-text">Payment is recorded, but stock deduction needs attention. Do not ship yet.</p>
          <p className="text-ui-12 text-tea-text-sec">{viewingInvoice.stock_exception}</p>
          <div className="flex flex-wrap gap-2">
            <BoxAction disabled={retryingStock} onClick={() => { void retryStock(viewingInvoice); }}>{retryingStock ? 'Retrying stock…' : 'Retry stock deduction'}</BoxAction>
            <BoxAction onClick={() => setConfirmState({ type: 'taken-by-hand', invoice: viewingInvoice })}>Already taken out by hand</BoxAction>
          </div>
        </div>
      )}

      {/* The teas, the money and what the person did, as the invoice itself reads. */}
      {bali ? <SheetSection label="Order items">
        <ul>{viewingInvoice.items?.map((item, i) => (
          <SheetLine key={item.id ?? i}
            name={baliLineName(item.custom_name || item.given_name || item.product_name || 'Item', item.quantity, item.quantity_unit)}
            amount={`${item.quantity} ${item.quantity_unit === 'unit' ? 'pcs' : 'g'}`}
            figure={<Figure>{baliLinePrice(item.quantity * item.price_at_sale, bali)}</Figure>} />
        ))}</ul>
        {viewingInvoice.status !== 'Void' && <InvoiceStockPlaces invoiceId={viewingInvoice.id} className="mt-3" />}
      </SheetSection> : <SendRecordPanel kind="invoice" id={viewingInvoice.id} shippingQuoteRevision={viewingInvoice.shipping_quote_revision} hideMoney={!!quoteDraft} plain className="mt-6" />}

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

      {bali ? <div className="mt-4 space-y-4">
        {canCancelBali(viewingInvoice) &&
          <ActionWord onClick={() => setConfirmState({ type: 'void', invoice: viewingInvoice })}>Cancel order</ActionWord>}
        {activeAccountId && <OrderAttribution invoiceId={viewingInvoice.id} accountId={activeAccountId} />}
      </div> : <>
      <div className="mt-6 border-t border-tea-border pt-2">
        {!quoteDraft && viewingInvoice.status === 'Draft' && (
          <div className="flex flex-wrap items-center gap-2 py-1">
            <span className="mr-auto min-w-0 text-ui-13 text-tea-text-sec">Not accepted yet, so no stock is held</span>
            <Button size="sm" variant="secondary" icon={<Check size={15} />} onClick={() => acceptDraft(viewingInvoice)}>Accept &amp; Make Order</Button>
          </div>
        )}
        {(canShip(viewingInvoice) || canShipNoChargeOrder(viewingInvoice)) && (
          <div className="flex flex-wrap items-center gap-2 py-1">
            <span className="mr-auto text-ui-13 text-tea-text-sec">{canShip(viewingInvoice) ? 'Paid, ready to go' : 'No charge, ready to go'}</span>
            {shipButton(viewingInvoice, 'secondary')}
          </div>
        )}
        {!quoteDraft && orderPlace(viewingInvoice) !== 'void' && orderTotal(viewingInvoice) > 0 && viewingInvoice.payment_status !== 'paid' && (
          <div className="py-1"><SendNextMove key={viewedSend.id} send={viewedSend} /></div>
        )}
        {viewedSend.live
          ? <SendActions send={viewedSend} canShare={!quoteDraft} onEdit={() => setEditInvoice(viewingInvoice)} onRemove={() => setRemoving(viewingInvoice.id)} />
          : <div className="flex justify-end"><ActionWord onClick={() => setConfirmState({ type: 'delete', invoice: viewingInvoice })}>Delete record</ActionWord></div>}
      </div>

      {/* Everything an order can still need, each put away under one word that says how it stands. */}
      <div className="mt-4 border-t border-tea-border" key={viewingInvoice.id}>
        {!quoteDraft && <SheetFold
          label="Payments"
          note={claimsOf(viewingInvoice) > 0 ? <Waits>Reported, check it</Waits> : paymentLabel(viewingInvoice)}
          startOpen={viewingInvoice.status === 'Void' && Boolean(viewingInvoice.refund_required)}
        >
          <OrderPaymentsPanel
            readOnly={viewingInvoice.status === 'Void' || viewingInvoice.status === 'Draft'}
            invoiceId={viewingInvoice.id}
            invoiceNumber={viewingInvoice.invoice_number}
            payment={viewingInvoice.payment}
            onChanged={() => { void refreshViewedInvoice(); }}
            plain
          />
          {viewingInvoice.status === 'Void' && (viewingInvoice.refund_required || Number(viewingInvoice.refunded_usd) > 0) && <OrderRefund
            key={`${activeAccountId}:${viewingInvoice.id}:${viewingInvoice.refunded_usd || 0}`}
            invoiceId={viewingInvoice.id}
            refunded={Number(viewingInvoice.refunded_usd) || 0}
            due={Number(viewingInvoice.refund_due_usd ?? Math.max(0, Number(viewingInvoice.payment?.paid_usd || 0) - Number(viewingInvoice.refunded_usd || 0)))}
            onChanged={() => { void refreshViewedInvoice(); }}
          />}
          {viewingInvoice.status !== 'Void' && viewingInvoice.status !== 'Draft' && (
            <OrderPayLink
              payment={viewingInvoice.payment}
              invoiceNumber={viewingInvoice.invoice_number}
              customerWhatsapp={viewingInvoice.customer_whatsapp ?? null}
              layout="block"
              className="mt-3"
            />
          )}
        </SheetFold>}
        {!quoteDraft && <SheetFold
          label="Shipping"
          note={viewingInvoice.shipping_quote_status === 'requested' ? <Waits>Quote needed</Waits>
            : viewingInvoice.tracking_number || (Number(viewingInvoice.shipping_cost_usd) > 0 ? usd(Number(viewingInvoice.shipping_cost_usd)) : viewingInvoice.shipping_destination || undefined)}
          startOpen={viewingInvoice.shipping_quote_status === 'requested' && viewingInvoice.status !== 'Void'}
        >
          <OrderShipping order={viewingInvoice} onChanged={() => refreshViewedInvoice(true)} />
        </SheetFold>}
        <SheetFold label="Lines and stock" note={unlinked && viewingInvoice.status !== 'Void' ? <Waits>Not linked to stock</Waits> : stockLabel(viewingInvoice)}>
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
                    {!item.product_id && (
                      <ActionWord strong className="!min-h-0 py-1" onClick={() => { setLinkingLine(i); linking.show(); }}>
                        Link to inventory
                      </ActionWord>
                    )}
                  </>
                ) : undefined}
              />
            ))}
          </ul>
          {viewingInvoice.status !== 'Void' && <InvoiceStockPlaces invoiceId={viewingInvoice.id} className="mt-3 border-t border-tea-border pt-3" />}
        </SheetFold>
        <SheetFold label="More">
          <div className="flex flex-wrap items-center gap-x-5">
        {!quoteDraft && viewingInvoice.customer_whatsapp && viewingInvoice.status !== 'Void' && (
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
            Tell them where it is on WhatsApp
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
        {viewingInvoice.status === 'Pending' && viewingInvoice.payment_status === 'unpaid' && !viewingInvoice.inventory_deducted && <ActionWord onClick={() => setSplitInvoice(viewingInvoice)}>Split order</ActionWord>}
            {viewingInvoice.status !== 'Void' && viewingInvoice.status !== 'Filled' && <ActionWord onClick={() => setConfirmState({ type: 'void', invoice: viewingInvoice })}>Void order</ActionWord>}
          </div>
          <dl className="my-3 grid grid-cols-1 gap-3 text-ui-13 text-tea-text-sec sm:grid-cols-2">
            <div><dt>Created</dt><dd>{stampMoment(viewingInvoice.created_at)}</dd></div>
            {viewingInvoice.payment_date && <div><dt>Paid at</dt><dd>{stampMoment(viewingInvoice.payment_date)}</dd></div>}
          </dl>
          {invoiceTimeline.length > 0 && (
          <ul className="space-y-1.5">
            {invoiceTimeline.map((log, i) => (
              <li key={log.id || i} className="flex flex-wrap items-baseline gap-x-3">
                <span className="num shrink-0 whitespace-nowrap text-ui-11 tabular-nums text-tea-text-dim sm:w-[150px]">{stampMoment(log.created_at)}</span>
                <span className="order-last min-w-0 basis-full break-words font-body text-ui-13 text-tea-text sm:order-none sm:flex-1 sm:basis-0"><span className={`${MICRO} pr-2 text-tea-text-sec`}>{log.action}</span>{log.details}</span>
                {log.user_email && <span className="ml-auto font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec sm:ml-0">{log.user_email}</span>}
              </li>
            ))}
          </ul>
          )}
          {activeAccountId && <OrderAttribution invoiceId={viewingInvoice.id} accountId={activeAccountId} />}
        </SheetFold>
      </div>
      </>}
    </Sheet>
  ) : null;

  const row = (order: DbOrder) => {
    const isVoid = order.status === 'Void';
    const local = order.bali && baliReceipt({ ...order, bali: order.bali });
    const needsReview = isQuoteDraft(order);
    const savedQuote = quoteAcceptance(order);
    const claims = claimsOf(order);
    const isOpen = invoiceParam === order.id;
    const send = sendById.get(order.id) ?? null;
    const line = orderWords(order, send);
    const isCopy = Boolean(send && copies.has(keyOf(send)));
    const canMarkPaid = !local && !isVoid && order.payment_status !== 'paid' && orderTotal(order) > 0;
    return (
      <IndexRow
        key={order.id}
        testId="sales-row"
        word="Invoice"
        caption={sentDay(order.created_at)}
        ground="Oolong"
        name={order.customer_name || 'No name'}
        after={order.notes ? (
          <span className="inline-flex max-w-full items-center gap-1">
            <span className="min-w-0">{order.invoice_number}</span>
            <span title={order.notes} className="shrink-0"><StickyNote size={10} aria-label="Has a note" /></span>
          </span>
        ) : order.invoice_number}
        afterIsFigure
        wrapReference
        noteOneLine={!local && !needsReview}
        note={<>
          {line.map((word, index) => <React.Fragment key={word}>{index > 0 && <Dot />}{word}</React.Fragment>)}
          {isCopy && <>{line.length > 0 && <Dot />}<Waits>Looks like a copy</Waits></>}
        </>}
        extra={(send && earlierViews(send)) || undefined}
        figure={<Figure>{local ? (isVoid && local.bali.paid_idr > 0 ? formatRupiah(local.bali.paid_idr) : local.amount) : usd(savedQuote?.total ?? orderTotal(order))}</Figure>}
        state={needsReview ? <Waits>{savedQuote ? 'Total' : 'Subtotal'}</Waits>
          : isVoid ? <Settled dim>Void</Settled>
          : local && claims > 0 ? <Waits>Reported</Waits>
          : local && local.bali.total_idr == null ? <Waits>Subtotal</Waits>
          : claims > 0 ? <span title={claims === 1 ? 'The customer reported one payment. It is not confirmed yet.' : `The customer reported ${claims} payments. They are not confirmed yet.`}><Waits>Awaiting confirmation</Waits></span>
          : order.payment_status === 'paid' ? <Settled>Paid</Settled>
          : local ? <Waits>Not paid yet</Waits>
          : orderTotal(order) === 0 ? <Settled>No charge</Settled> : <Waits>{paymentLabel(order)}</Waits>}
        press={local ? undefined : needsReview ? <Button size="sm" variant="quiet" onClick={() => {
          if (!isOpen) setInvoiceParam(order.id);
          else document.getElementById('shipping-quote')?.focus();
        }}>{savedQuote ? 'Review' : 'Shipping'}</Button>
          : canShip(order) || canShipNoChargeOrder(order) ? shipButton(order, 'quiet')
          : order.status === 'Draft' ? <Button size="sm" variant="quiet" icon={<Check size={15} />} onClick={() => acceptDraft(order)}>Accept</Button>
          : canMarkPaid ? <MarkPaidButton invoiceId={order.id} variant="quiet" /> : undefined}
        pressUnder
        aside={order.source_event_title ? (
          <Button
            variant="plain"
            onClick={() => navigate(order.source_event_id ? `/admin/events/${encodeURIComponent(order.source_event_id)}` : `/admin/events?search=${encodeURIComponent(order.source_event_title ?? '')}`)}
            className={`${MICRO} text-tea-text-sec hover:text-tea-gold-lt transition-colors`}
            title={`Attributed to: ${order.source_event_title}`}
          >{order.source_event_title}</Button>
        ) : undefined}
        onToggle={() => toggleInvoice(order)}
        open={isOpen}
        shown={!invoiceParam && besideId === order.id}
        dim={isVoid}
      >
        {/* One sheet, placed by the width of the screen: under its row here, beside the index on a wide one. */}
        {isOpen && !isWide && sheet && <SheetSlot host={sheetHost} className="relative mx-3 mb-4 mt-1" />}
      </IndexRow>
    );
  };

  // A phone has room for the words that hold something; a laptop shows every one.
  const tabs = ([['all', orders.length], ['draft', counts.draft], ['unpaid', counts.unpaid], ['ship', counts.ship], ['done', counts.done], ['void', counts.void], ['links', null]] as const)
    .filter(([id, count]) => isWide || count !== 0 || id === show || id === 'all')
    .map(([id, count]) => ({ id: id as Show, label: SHOW_WORD[id], count: count ?? undefined }));
  const openedCount = filteredOrders.filter(order => (sendById.get(order.id)?.opened_times ?? 0) > 0).length;
  const owedAmount = show === 'unpaid' && salesTotal(filteredOrders, true);
  // The one figure that goes with the word chosen: what is still to come in, or what came in.
  const heading = filteredOrders.length === 0 ? null
    : show === 'unpaid' ? <SubHead small title="Still to come in" note={<>{owedAmount && <><span className="num not-italic">{owedAmount}</span><Dot /></>}{openedCount} of {filteredOrders.length} opened</>} />
    : show === 'done' || show === 'paid' ? <SubHead small title={show === 'done' ? 'Paid and shipped' : 'Paid'} note={<span className="num not-italic">{salesTotal(filteredOrders, false)}</span>} />
    : null;

  const searchField = (
    <label className="flex min-h-tap basis-full items-center gap-2 lg:max-w-[220px] lg:basis-auto">
      <Search aria-hidden className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" />
      <input
        type="search"
        placeholder={show === 'links' ? 'Search links...' : 'Search orders...'}
        aria-label={show === 'links' ? 'Search links' : 'Search orders'}
        value={search}
        autoFocus={searchOpen && !isWide}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent font-body text-ui-14 text-tea-text outline-none placeholder:text-tea-text-sec focus:!shadow-none focus:!outline-none"
      />
    </label>
  );
  const settlementsWord = <ActionWord onClick={() => setSettlements('1')}>Settlements</ActionWord>;
  const newInvoice = (
    <BoxAction className="tap-target max-sm:!px-2" onClick={() => setShowQuickInvoice(true)}>
      <Plus size={11} className="hidden sm:block" /> Invoice
    </BoxAction>
  );
  const phoneActions = (
    <span className="ml-auto flex max-w-full flex-wrap items-center gap-x-1 sm:gap-x-4">
      {settlementsWord}
      <ActionWord aria-label="Search orders" aria-pressed={searchOpen} className="min-w-tap justify-center" onClick={() => { if (searchOpen) setSearch(''); setSearchOpen(!searchOpen); }}>
        {searchOpen ? <X size={16} /> : <Search size={16} />}
      </ActionWord>
      {!headSlot && newInvoice}
    </span>
  );

  return (
    <div className="h-full flex flex-col overflow-hidden bg-tea-bg">
      <div className="flex-1 overflow-auto custom-scrollbar bg-tea-bg">
        <div className="mx-auto w-full max-w-6xl px-4 pb-nav-gap md:px-6">

          {/* The words, then what the page can do. On a phone those few actions sit beside the page's title. */}
          {!isWide && headSlot && createPortal(phoneActions, headSlot)}
          <div className="flex flex-wrap items-center gap-x-5 border-b border-tea-border">
            <CapsTabs ariaLabel="Orders by where they stand" active={show} onChange={setShow} tabs={tabs} />
            {isWide ? <><span className="ml-auto">{settlementsWord}</span>{searchField}{newInvoice}</> : !headSlot && phoneActions}
            {!isWide && (searchOpen || search) && searchField}
          </div>

          {show === 'links' ? (
            <SentLinks links={Array.isArray(linksQuery.data?.sends) ? linksQuery.data.sends : []} loading={linksQuery.isPending} failed={linksQuery.isError} search={search} />
          ) : (
          <Book sheet={isWide && sheet ? <SheetSlot host={sheetHost} /> : null}>
            {sheetHost && sheet && createPortal(sheet, sheetHost)}
            <IndexFrame className="mt-6">
              {filteredOrders.length === 0 ? (
                <li className="flex flex-col items-center gap-2 px-3 py-12 text-center">
                  <span className={`${NOTE} text-ui-14`}>{search ? 'Nothing matched, try different words.' : show !== 'all' ? 'Nothing here right now.' : 'No orders yet.'}</span>
                  {(search || show !== 'all') && (
                    <ActionWord strong onClick={() => setSearchParams({ tab: 'orders' }, { replace: true })}>{/* history: refine */}Show every order</ActionWord>
                  )}
                </li>
              ) : (
                <>
                  {heading}
                  {awaiting.length > 0 && <SubHead small title="Awaiting confirmation" count={awaiting.length} />}
                  {awaiting.map(row)}
                  {awaiting.length > 0 && rest.length > 0 && <SubHead small title={SHOW_WORD[show]} />}
                  {rest.map(row)}
                </>
              )}
              {orders.length >= pageSize && (
                <li className="flex justify-center border-t border-tea-border px-3">
                  <ActionWord onClick={() => setPageSize(prev => prev + ORDERS_READ)}>Load more</ActionWord>
                </li>
              )}
            </IndexFrame>
          </Book>
          )}
        </div>
      </div>

      {/* CONFIRM MODAL */}
      <ConfirmModal
        isOpen={!!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
        isLoading={confirmLoading}
        title={
          confirmState?.type === 'ship' && confirmState.invoice.bali?.method === 'pickup' ? `Mark ${confirmState.invoice.invoice_number} picked up?`
          : confirmState?.type === 'ship' ? `Ship ${confirmState.invoice?.invoice_number}?`
          : confirmState?.type === 'no-charge-ship' ? `Fulfill no-charge order ${confirmState.invoice?.invoice_number}?`
          : confirmState?.type === 'void' ? `Cancel ${confirmState?.invoice?.invoice_number}?`
          : confirmState?.type === 'accept-unpriced' ? `Send ${confirmState.invoice?.invoice_number} with nothing charged?`
          : confirmState?.type === 'taken-by-hand' ? `${confirmState.invoice?.invoice_number}: stock already taken out?`
          : `Delete ${confirmState?.invoice?.invoice_number}?`
        }
        description={
          confirmState?.type === 'ship' && confirmState.invoice.bali ? (confirmState.invoice.bali.method === 'pickup'
            ? 'Confirm the buyer has collected the order in Ubud.' : 'Confirm you handed the order to the GoSend driver.')
          : confirmState?.type === 'ship' ? 'This marks the paid order shipped. Stock was deducted when payment was confirmed.'
          : confirmState?.type === 'no-charge-ship' ? 'Review the stock impact below. Shipping this no-charge order deducts stock once and records the shipment.'
          : confirmState?.type === 'void' && confirmState.invoice.bali && confirmState.invoice.bali.paid_idr > 0
            ? `This restores deducted stock. You’ll need to return ${formatRupiah(confirmState.invoice.bali.paid_idr)} through your bank, then record the refund here.`
          : confirmState?.type === 'void' ? (confirmState.invoice.payment_status === 'paid' || confirmState.invoice.payment_status === 'partial' ? 'This cancels the unshipped order, restores deducted stock and records the refund due. Confirmed payments stay in the history.' : 'This cancels the unpaid order and releases its stock hold.')
          : confirmState?.type === 'accept-unpriced'
            ? 'The customer will be asked for nothing for these. Price them first if that is not what you meant.'
          : confirmState?.type === 'taken-by-hand'
            ? 'You already counted these teas and pieces out of Stock yourself. The order is settled as paid and ready to mark handed over, and no stock is taken again.'
          : 'This will soft-delete this voided invoice. It can be recovered later.'
        }
        confirmLabel={
          confirmState?.type === 'ship' && confirmState.invoice.bali?.method === 'pickup' ? 'Mark picked up'
          : confirmState?.type === 'ship' ? 'Mark Shipped'
          : confirmState?.type === 'no-charge-ship' ? 'Fulfill & Deduct Stock'
          : confirmState?.type === 'void' ? 'Cancel Order'
          : confirmState?.type === 'accept-unpriced' ? 'Send anyway'
          : confirmState?.type === 'taken-by-hand' ? 'Settle without taking stock'
          : 'Delete'
        }
        variant={confirmState?.type === 'ship' || confirmState?.type === 'no-charge-ship' || confirmState?.type === 'accept-unpriced' || confirmState?.type === 'taken-by-hand' ? 'default' : 'destructive'}
      >
        {confirmState?.type === 'ship' && confirmState.invoice.bali?.method === 'gosend' && (
          <label className="block text-ui-13 text-tea-text-sec">GoSend tracking reference (optional)
            <input type="text" className="checkout-input mt-1" autoComplete="off" maxLength={500} disabled={confirmLoading}
              value={confirmState.tracking ?? confirmState.invoice.tracking_number ?? ''}
              onChange={event => setConfirmState({ ...confirmState, tracking: event.target.value })} />
            <span className="mt-1 block">The buyer can see this on their private order page.</span>
          </label>
        )}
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

      <ConfirmDialog
        isOpen={!bali && removing === viewingInvoice?.id && Boolean(viewingInvoice && viewedSend && canRemove(viewedSend))}
        title={`Delete ${viewingInvoice?.invoice_number}?`}
        message={`${viewingInvoice?.invoice_number} for ${viewingInvoice?.customer_name || 'this person'} is voided and leaves this list. Its pay link stops working and any stock it held comes back.`}
        confirmText="Delete it"
        confirmVariant="danger"
        onConfirm={() => { if (viewingInvoice) void removeInvoice(viewingInvoice); }}
        onCancel={() => setRemoving(null)}
      />

      {/* SPLIT ORDER MODAL */}
      <SplitOrderModal
        isOpen={!!splitInvoice}
        onClose={() => setSplitInvoice(null)}
        onSuccess={() => { refetch(); }}
        invoice={splitInvoice}
        showToast={showToast}
      />

      {/* EDIT ORDER MODAL */}
      {linking.open && linkingLine !== null && viewingInvoice && !bali && (
        <StockPickDialog title={`Link “${viewingInvoice.items?.[linkingLine]?.custom_name || 'this line'}”`} param="link_tea" onClose={linking.hide} keep={anyProduct} choose={tea => void handleLinkProduct(tea)} />
      )}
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
          setRecordingSale(false);
          setQuickInvoicePrefill(null);
        }}
        onSuccess={() => {
          setQuickInvoicePrefill(null);
          refetch();
        }}
        products={products}
        showToast={showToast}
        prefill={quickInvoicePrefill ?? undefined}
        sale={recordingSale}
      />
    </div>
  );
};
