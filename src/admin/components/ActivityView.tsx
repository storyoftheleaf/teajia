import React from 'react';
import { stampMoment } from '../../lib/serverStamp';
import { formatRupiah } from '../../lib/baliOrder';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { useStepParam } from '../../hooks/useStepParam';
import { RefreshCw } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { OrdersView } from './OrdersView';
import { RecordsView } from './SoldItemsView';
import { PendingView, type InquirySlot } from './PendingView';
import { Figure, GroupHead, IndexRow, Settled, SheetUnder } from './IndexRow';
import { ActionWord, BoxAction, Sheet, SheetFoot, SheetLine, SheetSection, Trouble } from './Sheet';
import { CAPS, Dot, NOTE, Waits } from './sendType';
import { WholesaleOrdersList } from '../views/WholesaleOrdersList';
import { usePendingAttendees } from '../hooks/useEventData';
import { usePendingInvoicesSummary, usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import {
  api,
  ApiError,
  isTokenScopedToAccount,
  type InquiryRecord,
  type InquiryStatus,
} from '../../lib/api';
import { useToast } from './Toast';
import { Product } from '../types';
import { useAppStore } from '../../lib/store';

const CollectionsView = lazyPreload(() => import('../views/CollectionsView').then(m => ({ default: m.CollectionsView })));

// Sales. Collections came in from Publish, for someone who does both (Adrian,
// 2026-12-25). The rest are four tabs (2026-09-29, todo/plans/archive/manage-regroup.md): Waiting holds
// what used to be Pending and Inquiries, one queue of things someone is
// waiting on; Ledger holds the stock ledger, the activity log and the sold-out
// archive under one tab with its own switch; Wholesale moved in from Network.
// The old tab names still open the tab that now holds them, because the
// dashboard, Your Table and older links carry them.
type ActivityTab = 'waiting' | 'orders' | 'collections' | 'wholesale' | 'ledger';
const VALID_TABS: ActivityTab[] = ['waiting', 'orders', 'collections', 'wholesale', 'ledger'];
const TAB_ALIASES: Record<string, ActivityTab> = { pending: 'waiting', inquiries: 'waiting', log: 'ledger' };

function resolveTab(raw: string | null): ActivityTab {
  if (!raw) return 'waiting';
  if ((VALID_TABS as string[]).includes(raw)) return raw as ActivityTab;
  return TAB_ALIASES[raw] ?? 'waiting';
}

interface ActivityViewProps {
  products: Product[];
  canManageInventory?: boolean;
  /** Collections ask for the publish permission as well as the one that opens Sales. */
  canUseCollections?: boolean;
}

function usePendingCount() {
  const { data: orders = [] } = usePendingInvoicesSummary();
  // Reuse the same hook (same queryKey + queryFn) as PendingView so the cache
  // is never poisoned by a raw-data queryFn registered here first.
  const { data: rsvps = [] } = usePendingAttendees();
  return (orders?.length ?? 0) + rsvps.length;
}

/**
 * How many orders carry a payment the customer has reported and Adrian has not
 * confirmed. This is the count that puts a number on the Orders tab, so a report
 * arriving is visible from the same place the rest of the admin's work is.
 *
 * It cannot ride the pending-summary cache above: that query filters to Pending
 * orders, and a report can land on a Filled order that is only part paid.
 */
function useClaimsPendingCount() {
  const scope = usePrivateQueryScope();
  const { data } = useQuery({
    queryKey: ['invoices-claims-summary', ...scope.key],
    staleTime: 60_000,
    enabled: scope.ready,
    queryFn: async () => {
      const rows = await api.invoices.list(200);
      return rows.filter(row => (Number(row.payment?.claims_pending) || 0) > 0).length;
    },
  });
  return scope.ready ? data ?? 0 : 0;
}

export const ActivityView: React.FC<ActivityViewProps> = ({ products, canManageInventory = false, canUseCollections = false }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const asked = resolveTab(rawTab);
  const activeTab: ActivityTab = asked === 'collections' && !canUseCollections ? 'waiting' : asked;
  // Which part of the ledger an old ?tab=log link asked for.
  const ledgerStart: 'ledger' | 'log' = rawTab === 'log' ? 'log' : 'ledger';
  // Each tab is a step in history (CLAUDE.md, "Back and forward").
  const [, stepTab] = useStepParam('tab', activeTab);
  const setActiveTab = (tab: ActivityTab) => stepTab(tab, { only: true });
  const navigate = useNavigate();
  const start = (what: 'invoice' | 'sale') => navigate(`/admin/activity?tab=orders&qi=1${what === 'sale' ? '&sale=1' : ''}`);
  const pendingCount = usePendingCount();
  const [headSlot, setHeadSlot] = React.useState<HTMLElement | null>(null);
  const activeAccountId = useAppStore(state => state.activeAccountId);
  const scope = usePrivateQueryScope();
  const inquiryAccountReady = scope.ready;

  const inquiryCountQuery = useQuery({
    queryKey: ['inquiries-new-count', ...scope.key],
    staleTime: 60_000,
    enabled: inquiryAccountReady,
    queryFn: async () => {
      const data = await api.inquiries.list('new');
      if (data.inquiries.some(inquiry => inquiry.account_id !== activeAccountId)) {
        throw new Error('Inquiry response account mismatch');
      }
      return data.inquiries;
    },
  });
  const newInquiryCount = !inquiryAccountReady || inquiryCountQuery.isError ? undefined : inquiryCountQuery.data?.length;
  const claimsPendingCount = useClaimsPendingCount();

  // The Collections tab's own list, so opening it is instant.
  const collectionsQuery = useQuery({
    queryKey: ['admin-collections'],
    queryFn: () => api.collections.list(),
    staleTime: 60_000,
    enabled: canUseCollections && scope.ready,
  });
  const collectionCount = collectionsQuery.data?.collections?.length;

  const waitingCount = pendingCount + (newInquiryCount ?? 0);
  const countUnavailable = inquiryAccountReady && inquiryCountQuery.isError;
  // Keep the retry target intact. On a narrow phone the tabs can use some
  // of the side padding and, if necessary, wrap beside the retry button.
  const tabSpace = countUnavailable
    ? 'max-sm:-mr-4 max-[360px]:-ml-2 max-[360px]:[&>[role=group]]:gap-x-1.5'
    : waitingCount > 0 && claimsPendingCount > 0 ? 'max-[360px]:-mx-2' : '';
  const tabs: { id: ActivityTab; label: string; count?: React.ReactNode }[] = [
    {
      id: 'waiting',
      label: 'Waiting',
      count: countUnavailable
        ? <span aria-label="Inquiry count unavailable" title="Inquiry count unavailable">(?)</span>
        : waitingCount > 0 ? <span aria-label={`Waiting count ${waitingCount}`}>{waitingCount}</span> : undefined,
    },
    { id: 'orders', label: 'Orders', count: claimsPendingCount > 0 ? <span aria-label={`Orders count ${claimsPendingCount}`}>{claimsPendingCount}</span> : undefined },
    ...(canUseCollections ? [{ id: 'collections' as const, label: 'Collections', count: collectionCount || undefined }] : []),
    // The Sales route admits only the sell bundle, which is what wholesale needs.
    { id: 'wholesale', label: 'Wholesale' },
    { id: 'ledger', label: 'Ledger' },
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden bg-tea-bg">
      {/* Page header and tabs */}
      <div className="flex-shrink-0">
        <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
          <header className="flex min-w-0 flex-wrap items-center gap-x-2 max-[360px]:-mx-2 max-[360px]:gap-x-1 pb-1 pt-4 sm:gap-x-4 lg:items-baseline lg:pt-6">
            <h1 className="h2">Sales</h1>
            {/* On a phone the open tab's few actions sit here, beside the title. */}
            <div ref={setHeadSlot} className={`ml-auto flex max-w-full ${activeTab === 'orders' ? 'max-[374px]:order-last max-[374px]:basis-full' : ''} lg:hidden`} />
            {/* The two things a person starts here (Adrian, 2027-01-01: Sales holds invoice and sale). Collections puts its own + beside the title. */}
            {(activeTab === 'waiting' || activeTab === 'orders') && <div className="flex gap-2 max-[374px]:ml-auto lg:hidden" role="group" aria-label="Start">
              <BoxAction className="tap-target max-sm:!px-2" onClick={() => start('sale')}>Sale</BoxAction>
              <BoxAction className="tap-target max-sm:!px-2" onClick={() => start('invoice')}>Invoice</BoxAction>
            </div>}
            <p className={`${NOTE} hidden text-ui-13 lg:block`}>Orders, payments, and customer inquiries</p>
          </header>
          <div className={`flex items-center border-b border-tea-border sm:gap-x-2 [&>[role=group]]:gap-y-1 max-[360px]:[&>[role=group]>button]:tracking-normal ${tabSpace}`}>
            <CapsTabs compact ariaLabel="Sales" active={activeTab} onChange={setActiveTab} tabs={tabs} />
            {countUnavailable && (
              <Button
                variant="plain"
                type="button"
                aria-label="Retry inquiry count"
                title="Retry inquiry count"
                onClick={() => { void inquiryCountQuery.refetch(); }}
                className="tap-target text-tea-text-sec hover:text-tea-text"
              >
                <RefreshCw size={12} aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === 'waiting' && (
          <InquiriesView accountId={activeAccountId} accountReady={inquiryAccountReady}>
            {inquiries => <PendingView inquiries={inquiries} />}
          </InquiriesView>
        )}
        {activeTab === 'orders' && <OrdersView headSlot={headSlot} />}
        {activeTab === 'collections' && <React.Suspense fallback={null}><CollectionsView inSales headSlot={headSlot} /></React.Suspense>}
        {activeTab === 'wholesale' && <WholesaleOrdersList embedded />}
        {/* One Ledger: the stock ledger, the activity log and the sold-out
            archive, switched inside it rather than as three Sales tabs. */}
        {activeTab === 'ledger' && <RecordsView key={ledgerStart} products={products} canManageInventory={canManageInventory} initialTab={ledgerStart} showTabs />}
      </div>
    </div>
  );
};

// ── Inline InquiriesView ─────────────────────────────────────────────────────

const STATUS_LABELS: Record<InquiryStatus, string> = {
  new: 'New',
  seen: 'Seen',
  replied: 'Replied',
  closed: 'Closed',
};

const INQUIRY_FILTERS = [
  { id: 'all', label: 'All' },
  ...(Object.keys(STATUS_LABELS) as InquiryStatus[]).map(status => ({ id: status, label: STATUS_LABELS[status] })),
] as const;
type InquiryFilter = 'all' | InquiryStatus;

// Placeholder word in the tile, Adrian's to settle.
const TILE_INQUIRY = 'Inquiry';
const inquiryKey = (id: string) => `inquiry:${id}`;

function shortDay(value: string): string {
  const day = new Date(value);
  return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const itemAmount = (item: InquiryRecord['items'][number]) =>
  `${item.packs && item.packs > 1 ? `${item.packs} × ` : ''}${item.packGrams ?? item.quantityGrams ?? item.qty ?? ''}${item.category === 'ware' ? ' pcs' : ' g'}`;

/**
 * The inquiries of Sales > Waiting. It owns their data and what can be done to
 * one, and hands the Waiting index its group of rows and its sheet.
 */
function InquiriesView({ accountId, accountReady, children }: { accountId: string | null; accountReady: boolean; children: (slot: InquirySlot) => React.ReactNode }) {
  const qc = useQueryClient();
  const scope = usePrivateQueryScope();
  const navigate = useNavigate();
  const { showToast } = useToast();
  // Which statuses show: a refinement, kept in the address.
  const [filterParam, setFilterParam] = useStepParam('inquiries', 'all');
  const filter: InquiryFilter = INQUIRY_FILTERS.some(f => f.id === filterParam) ? filterParam as InquiryFilter : 'all';
  const setFilter = (next: InquiryFilter) => setFilterParam(next, { refine: true }); // history: refine
  /**
   * Inquiries converted in this session, so the card flips the moment the
   * request returns rather than waiting on the list refetch. The server field
   * is the source of truth; this only covers the gap.
   */
  const [convertedHere, setConvertedHere] = React.useState<Record<string, string>>({});

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-inquiries', accountId, scope.key[1], scope.key[2], filter],
    staleTime: 30_000,
    enabled: accountReady && scope.ready,
    queryFn: async () => {
      const res = await api.inquiries.list(filter === 'all' ? undefined : filter);
      if (res.inquiries.some(inquiry => inquiry.account_id !== accountId)) {
        throw new Error('Inquiry response account mismatch');
      }
      return res.inquiries;
    },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status, accountId: initiatingAccountId }: { id: string; status: InquiryStatus; accountId: string }) => {
      if (!isTokenScopedToAccount(initiatingAccountId)) {
        throw new Error('Account switch is still completing');
      }
      return api.inquiries.updateStatus(id, status);
    },
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: ['admin-inquiries', variables.accountId] });
      qc.invalidateQueries({ queryKey: ['inquiries-new-count', variables.accountId] });
      if (variables.accountId === accountId) updateStatus.reset();
    },
    onSettled: (_result, _error, variables) => {
      if (variables.accountId !== accountId) updateStatus.reset();
    },
  });

  /**
   * Open the order an inquiry became. `?tab=orders&search=` is how the admin
   * already reaches one order from elsewhere, so this reuses it rather than
   * inventing a route. The invoice number reads better in the search box; the
   * id is the fallback when only that is known, which is why the orders list
   * matches on id too.
   */
  const openOrder = (reference: string) => {
    navigate(`/admin/activity?tab=orders&search=${encodeURIComponent(reference)}`);
  };

  const convert = useMutation({
    mutationFn: async ({ id, accountId: initiatingAccountId }: { id: string; accountId: string }) => {
      if (!isTokenScopedToAccount(initiatingAccountId)) {
        throw new Error('Account switch is still completing');
      }
      try {
        const result = await api.inquiries.convert(id);
        return { ...result, alreadyConverted: false };
      } catch (err) {
        // Two admin windows, one inquiry. The second one is not an error: the
        // order it wanted already exists, so treat it as arriving second.
        if (err instanceof ApiError && err.status === 409 && typeof err.data?.invoice_id === 'string') {
          return { invoice_id: err.data.invoice_id, invoice_number: '', alreadyConverted: true };
        }
        throw err;
      }
    },
    onSuccess: (result, variables) => {
      setConvertedHere(prev => ({ ...prev, [variables.id]: result.invoice_id }));
      qc.invalidateQueries({ queryKey: ['admin-inquiries', variables.accountId] });
      qc.invalidateQueries({ queryKey: ['inquiries-new-count', variables.accountId] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['invoices-pending-summary'] });
      showToast(
        result.alreadyConverted
          ? 'This inquiry was already turned into an order. Opening it.'
          : `Order ${result.invoice_number} created from this inquiry.`,
        'success',
      );
      openOrder(result.invoice_number || result.invoice_id);
    },
  });

  const submitConvert = (variables: { id: string; accountId: string }) => {
    convert.reset();
    convert.mutate(variables);
  };

  React.useEffect(() => {
    updateStatus.reset();
    convert.reset();
    setConvertedHere({});
  }, [accountId, scope.key[1], scope.key[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitStatusUpdate = (variables: { id: string; status: InquiryStatus; accountId: string }) => {
    updateStatus.reset();
    updateStatus.mutate(variables);
  };

  const inquiries = !accountReady || isError ? [] : data ?? [];
  const failedUpdate = updateStatus.isError && updateStatus.variables?.accountId === accountId
    ? updateStatus.variables
    : null;

  const convertStateOf = (inq: InquiryRecord) => {
    const convertedInvoiceId = inq.converted_invoice_id ?? convertedHere[inq.id] ?? null;
    const isConverting = convert.isPending && convert.variables?.id === inq.id;
    const convertFailed = convert.isError
      && convert.variables?.id === inq.id
      && convert.variables?.accountId === accountId;
    const convertErrorMessage = convert.error instanceof Error && convert.error.message
      ? convert.error.message
      : 'Could not turn this inquiry into an order.';
    return { convertedInvoiceId, isConverting, convertFailed, convertErrorMessage };
  };

  const statusTrouble = failedUpdate && (
    <Trouble onRetry={() => submitStatusUpdate(failedUpdate)}>Could not update inquiry status.</Trouble>
  );

  const sheet = (key: string): React.ReactNode | null => {
    const inq = inquiries.find((candidate: InquiryRecord) => inquiryKey(candidate.id) === key);
    if (!inq) return null;
    const { convertedInvoiceId, isConverting, convertFailed, convertErrorMessage } = convertStateOf(inq);
    return (
      <Sheet
        label={`Inquiry, ${inq.name}`}
        kind="Inquiry"
        refText={inq.source && inq.source !== 'cart' ? inq.source : undefined}
        title={inq.name}
        sub={<>{inq.email}{inq.phone && <><Dot />{inq.phone}</>}<Dot />{stampMoment(inq.created_at)}</>}
      >
        <SheetSection>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {inq.status === 'new' ? <Waits>{STATUS_LABELS[inq.status]}</Waits> : <Settled dim={inq.status === 'closed'}>{STATUS_LABELS[inq.status] ?? inq.status}</Settled>}
            <select
              value={inq.status}
              disabled={updateStatus.isPending}
              aria-label={`Status for ${inq.name || inq.ref_number || 'inquiry'}`}
              onChange={e => accountId && submitStatusUpdate({ id: inq.id, status: e.target.value as InquiryStatus, accountId })}
              className={`tap-target rounded-md border border-tea-border bg-tea-surface px-3 ${CAPS} text-tea-text`}
            >
              {Object.entries(STATUS_LABELS).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
          </div>
          {failedUpdate?.id === inq.id && <div className="pt-2">{statusTrouble}</div>}
        </SheetSection>

        {(inq.items ?? []).length > 0 && (
          <SheetSection>
            <ul>
              {inq.items.map((item, i) => <SheetLine key={i} name={item.name} amount={itemAmount(item)} />)}
            </ul>
            {(inq.bali || inq.total_usd != null) && (
              <p className="flex items-baseline justify-end gap-3 pt-3">
                <span className={`${CAPS} text-tea-text-sec`}>{inq.bali ? 'Subtotal' : 'Total'}</span>
                <span className="num text-ui-20 font-medium tabular-nums text-tea-text">{inq.bali ? formatRupiah(inq.bali.subtotal_idr) : `$${Number(inq.total_usd).toFixed(2)}`}</span>
              </p>
            )}
          </SheetSection>
        )}

        {inq.message && (
          <SheetSection>
            <p className="font-body text-ui-13 italic leading-relaxed text-tea-text">{inq.message}</p>
          </SheetSection>
        )}

        <SheetFoot>
          {convertedInvoiceId ? (
            <>
              <span className={`${NOTE} text-ui-13`}>Turned into an order</span>
              <ActionWord onClick={() => openOrder(convertedInvoiceId)}>Open order</ActionWord>
            </>
          ) : (
            <BoxAction disabled={isConverting || !accountId} onClick={() => accountId && submitConvert({ id: inq.id, accountId })}>
              {isConverting ? 'Turning into order…' : 'Turn into order'}
            </BoxAction>
          )}
        </SheetFoot>
        {convertFailed && (
          <Trouble className="pt-2" onRetry={() => accountId && submitConvert({ id: inq.id, accountId })}>{convertErrorMessage}</Trouble>
        )}
      </Sheet>
    );
  };

  const group: InquirySlot['group'] = ({ open, shown, toggle }) => (
    <>
      <GroupHead id="waiting-inquiries" label="Inquiries" count={accountReady && isError ? '(?)' : inquiries.length > 0 ? inquiries.length : undefined}>
        <CapsTabs compact ariaLabel="Inquiries by status" active={filter} onChange={setFilter} tabs={INQUIRY_FILTERS} />
      </GroupHead>

      {accountReady && isLoading && (
        <li className={`${NOTE} px-3 py-3 text-ui-13`}>Loading…</li>
      )}

      {accountReady && isError && (
        <li className="px-3 py-3">
          <Trouble onRetry={() => { void refetch(); }} detail={error instanceof Error ? error.message : undefined}>Could not load inquiries</Trouble>
        </li>
      )}

      {/* On the sheet when that inquiry is the one written out; here otherwise. */}
      {failedUpdate && (
        <li className={`border-b border-tea-border px-3 py-3 ${inquiryKey(failedUpdate.id) === open ? 'hidden' : inquiryKey(failedUpdate.id) === shown ? 'lg:hidden' : ''}`}>{statusTrouble}</li>
      )}

      {accountReady && !isLoading && !isError && inquiries.length === 0 && (
        <li className="px-3 py-8 text-center">
          <div className="font-display text-ui-17 text-tea-text">No inquiries</div>
          <p className={`${NOTE} mt-1 text-ui-13`}>
            {filter !== 'all' ? `Nothing with status "${STATUS_LABELS[filter]}" right now.` : 'New customer inquiries will appear here.'}
          </p>
        </li>
      )}

      {inquiries.map((inq: InquiryRecord) => {
        const key = inquiryKey(inq.id);
        const { convertedInvoiceId } = convertStateOf(inq);
        const items = inq.items ?? [];
        const summary = items.length === 0 ? inq.message || undefined
          : items.length === 1 ? items[0].name : `${items[0].name} and ${items.length - 1} more`;
        return (
          <IndexRow
            key={inq.id}
            word={TILE_INQUIRY}
            caption={shortDay(inq.created_at)}
            ground="White"
            name={inq.name}
            after={inq.source && inq.source !== 'cart' ? inq.source : undefined}
            note={convertedInvoiceId ? 'Turned into an order' : summary}
            noteOneLine={!convertedInvoiceId}
            pressUnder
            figure={inq.bali ? <Figure>Subtotal {formatRupiah(inq.bali.subtotal_idr)}</Figure> : inq.total_usd != null && Number(inq.total_usd) > 0 ? <Figure>${Number(inq.total_usd).toFixed(2)}</Figure> : undefined}
            state={inq.status === 'new' ? <Waits>{STATUS_LABELS[inq.status]}</Waits> : <Settled dim={inq.status === 'closed'}>{STATUS_LABELS[inq.status] ?? inq.status}</Settled>}
            press={convertedInvoiceId ? <ActionWord onClick={() => openOrder(convertedInvoiceId)}>Open order</ActionWord> : undefined}
            onToggle={() => toggle(key)}
            open={open === key}
            shown={shown === key}
          >
            {open === key && <SheetUnder>{sheet(key)}</SheetUnder>}
          </IndexRow>
        );
      })}
    </>
  );

  return <>{children({
    firstKey: inquiries[0] ? inquiryKey(inquiries[0].id) : null,
    count: accountReady && isError ? '(?)' : inquiries.length,
    group,
    sheet,
  })}</>;
}
