import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Papa from 'papaparse';
import { ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { Product } from '../types';
import { useActivityLogs, useStockLedger } from '../hooks/useAdminData';
import { api } from '../../lib/api';
import { useToast } from './Toast';
import { fmtNum } from '../../utils/formatNumber';
import { useStepParam } from '../../hooks/useStepParam';
import { Button } from '../../components/shared/Button';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { Figure, IndexFrame, IndexRow, Settled } from './IndexRow';
import { ActionWord } from './Sheet';
import { Dot, NOTE } from './sendType';

/**
 * The Ledger of Sales: the sold-out archive, the activity log and the stock
 * ledger, each a framed index in the hand of Everything sent, set to a reading
 * measure. Which of the three is showing is a step in the address (`sub`); the
 * log's kind and search refine it.
 */

const PAGE_SIZE = 50;

const ACTION_TYPES = [
  { value: '', label: 'All' },
  { value: 'FULFILLMENT', label: 'Fulfillment' },
  { value: 'INVOICE_CREATED', label: 'Created' },
  { value: 'INVOICE_VOIDED', label: 'Voided' },
  { value: 'INVOICE_EDITED', label: 'Edited' },
  { value: 'INVOICE_SPLIT', label: 'Split' },
  { value: 'INVOICE_DELETED', label: 'Deleted' },
  { value: 'STOCK_ADJUSTED', label: 'Stock Adj.' },
  { value: 'PRODUCT_SOLD_OUT', label: 'Sold Out' },
];

// Humanize a raw log action code (e.g. INVOICE_CREATED to "Created").
// Falls back to title-casing the raw code if unmapped.
const ACTION_LABEL = (action: string): string => {
  const match = ACTION_TYPES.find(a => a.value === action);
  if (match) return match.label;
  return action
    .toLowerCase()
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
};

/** The tile's ground for a line of the log, by what kind of thing happened. */
const LOG_GROUND: Record<string, string> = {
  INVOICE_VOIDED: 'Dark',
  INVOICE_DELETED: 'Dark',
  PRODUCT_SOLD_OUT: 'Dark',
  STOCK_ADJUSTED: 'White',
};

const REASON_LABELS: Record<string, string> = {
  FULFILLMENT: 'Sale',
  VOID: 'Void Restore',
  MANUAL_ADJUST: 'Manual',
  IMPORT: 'Import',
  CREATION: 'Created',
};

type Sub = 'archive' | 'log' | 'stock';
const SUBS: ReadonlyArray<{ id: Sub; label: string }> = [
  { id: 'archive', label: 'Archive' },
  { id: 'log', label: 'Log' },
  { id: 'stock', label: 'Stock Ledger' },
];

/** The day a thing happened, as the tile sets it. */
function tileDay(iso: string): { day?: string; word?: string; caption: string } {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { word: TILE_NO_DATE, caption: '' };
  return { day: String(d.getDate()), caption: d.toLocaleDateString(undefined, { month: 'short' }) };
}
/** Placeholder tile word for a line with no date; naming is Adrian's. */
const TILE_NO_DATE = 'Entry';

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

const grams = (n: number) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });

const Quiet: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className={`${NOTE} px-3 py-8 text-center text-ui-15`}>{children}</li>
);

/** The foot of a long index: where it stands, and the way on. */
const Pager: React.FC<{ offset: number; total: number; label: string; onOffset: (next: number) => void }> = ({ offset, total, label, onOffset }) => (
  total > PAGE_SIZE ? (
    <li className="flex flex-wrap items-center justify-between gap-x-4 px-3">
      <span className="num text-ui-11 tabular-nums text-tea-text-dim">{offset + 1} to {Math.min(offset + PAGE_SIZE, total)} of {total}</span>
      <span className="flex items-center gap-x-2">
        <Button variant="plain" type="button" aria-label={`Previous ${label} page`} onClick={() => onOffset(Math.max(0, offset - PAGE_SIZE))} disabled={offset === 0}
          className="tap-target text-tea-text-sec transition-colors hover:text-tea-text disabled:opacity-30">
          <ChevronLeft size={14} aria-hidden />
        </Button>
        <ActionWord onClick={() => onOffset(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total}>Load more</ActionWord>
        <Button variant="plain" type="button" aria-label={`Next ${label} page`} onClick={() => onOffset(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total}
          className="tap-target text-tea-text-sec transition-colors hover:text-tea-text disabled:opacity-30">
          <ChevronRight size={14} aria-hidden />
        </Button>
      </span>
    </li>
  ) : null
);

export const RecordsView = ({ products, canManageInventory, initialTab }: {
  products: Product[];
  canManageInventory: boolean;
  initialTab?: 'archive' | 'log' | 'ledger';
  /** Kept for the host: the three are always switched inside the Ledger now. */
  showTabs?: boolean;
}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const startSub: Sub = initialTab === 'log' ? 'log' : initialTab === 'ledger' ? 'stock' : 'archive';
  const [subParam, setSub] = useStepParam('sub', startSub);
  const sub: Sub = subParam === 'archive' || subParam === 'log' || subParam === 'stock' ? subParam : startSub;
  const soldOutProducts = products.filter(p => p.status === 'Sold Out');
  const openableStockIds = new Set(canManageInventory ? products.map(product => product.id) : []);
  const typeById = new Map(products.map(product => [product.id, product.type]));
  const toStock = (id: string | undefined) => (id && openableStockIds.has(id)
    ? { title: 'Open in Stock', to: `/admin/stock?panel=${encodeURIComponent(id)}` }
    : undefined);

  // Log
  const [logOffset, setLogOffset] = useState(0);
  const [logAction, setLogActionParam] = useStepParam('action');
  const [logSearch, setLogSearchParam] = useStepParam('q');
  const [logSearchInput, setLogSearchInput] = useState(logSearch);

  const { data: logData, isLoading: logsLoading } = useActivityLogs({
    limit: PAGE_SIZE,
    offset: logOffset,
    action: logAction || undefined,
    search: logSearch || undefined,
  });
  const logs = logData?.logs || [];
  const logsTotal = logData?.total || 0;

  // Stock ledger
  const [ledgerOffset, setLedgerOffset] = useState(0);
  const { data: ledgerData, isLoading: ledgerLoading } = useStockLedger(null, PAGE_SIZE, ledgerOffset);
  const ledgerEntries = ledgerData?.entries || [];
  const ledgerTotal = ledgerData?.total || 0;

  // Archive reactivation
  const [reactivating, setReactivating] = useState<string | null>(null);
  const handleReactivate = async (product: Product) => {
    setReactivating(product.id);
    try {
      await api.products.updateByDomain(product.id, { status: 'Active' });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast(`${product.givenName || product.productName} reactivated.`, 'success');
    } catch (err: any) {
      showToast('Reactivation failed: ' + err.message, 'error');
    }
    setReactivating(null);
  };

  const handleExportArchive = () => {
    const csv = Papa.unparse(soldOutProducts.map(p => ({
      Type: p.type,
      'Given Name': p.givenName,
      'Product Name': p.productName,
      Year: p.year,
      Origin: `${p.originRegion}, ${p.originCountry}`,
      Vendor: p.vendor || 'N/A',
      'Cost (USD)': p.costPerGramUSD,
      'Retail (USD)': p.pricePerGramUSD,
      'Last Stock': p.stockGrams,
    })));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `teajia_sold_archive_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleLogSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setLogSearchParam(logSearchInput, { refine: true }); // history: refine
    setLogOffset(0);
  };
  const clearLogFilters = () => {
    setLogActionParam(null, { refine: true }); // history: refine
    setLogSearchParam(null, { refine: true }); // history: refine
    setLogSearchInput('');
    setLogOffset(0);
  };

  const activeCount = sub === 'archive' ? soldOutProducts.length : sub === 'log' ? logsTotal : ledgerTotal;
  const activeLabel =
    sub === 'archive' ? (soldOutProducts.length === 1 ? 'item' : 'items') :
    sub === 'log'     ? (logsTotal === 1 ? 'entry' : 'entries') :
                        (ledgerTotal === 1 ? 'movement' : 'movements');

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-nav-gap md:px-6">
      <div className="max-w-[800px]">
        <div className="flex flex-wrap items-center gap-x-5 border-b border-tea-border">
          <CapsTabs ariaLabel="Ledger" active={sub} onChange={id => setSub(id)} tabs={SUBS} />
          <span className="num text-ui-11 tabular-nums text-tea-text-dim sm:ml-auto">{activeCount} {activeLabel}</span>
          {sub === 'log' && (
            <form onSubmit={handleLogSearch} className="flex min-h-tap basis-full items-center gap-2 border-t border-tea-border sm:max-w-[200px] sm:basis-auto sm:border-t-0">
              <Search aria-hidden className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" />
              <input
                type="search"
                placeholder="search"
                aria-label="Search the log"
                value={logSearchInput}
                onChange={(e) => setLogSearchInput(e.target.value)}
                className="w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent font-body text-ui-14 text-tea-text outline-none placeholder:text-tea-text-sec"
              />
            </form>
          )}
          {sub === 'archive' && (
            <ActionWord onClick={handleExportArchive} disabled={soldOutProducts.length === 0}>Export CSV</ActionWord>
          )}
        </div>

        {sub === 'log' && (
          <div className="border-b border-tea-border">
            <CapsTabs ariaLabel="Kind of action" active={logAction || 'all'}
              onChange={id => { setLogActionParam(id === 'all' ? null : id, { refine: true }); setLogOffset(0); }} // history: refine
              tabs={ACTION_TYPES.map(at => ({ id: at.value || 'all', label: at.label }))} />
          </div>
        )}

        <IndexFrame className="mt-6 w-full">
          {sub === 'archive' && (
            soldOutProducts.length === 0 ? <Quiet>No sold out products.</Quiet> : soldOutProducts.map(product => {
              const soldOutAt = (product as any).soldOutAt ? new Date((product as any).soldOutAt) : null;
              const busy = reactivating === product.id;
              return (
                <IndexRow
                  key={product.id}
                  day={product.year ? String(product.year) : undefined}
                  word={product.year ? undefined : product.type.split(' ')[0]}
                  caption={product.type.split(' ')[0]}
                  pressUnder
                  ground={product.type}
                  name={product.givenName || product.productName}
                  nameLink={toStock(product.id)}
                  note={[
                    product.givenName ? product.productName : '',
                    product.vendor,
                    product.costPerGramUSD != null ? `Cost $${fmtNum(product.costPerGramUSD)}/g` : '',
                  ].filter(Boolean).map((part, i) => <React.Fragment key={i}>{i > 0 && <Dot />}{part}</React.Fragment>)}
                  figure={product.pricePerGramUSD != null ? <Figure>${fmtNum(product.pricePerGramUSD)}/g</Figure> : undefined}
                  state={<Settled>{soldOutAt && !isNaN(soldOutAt.getTime()) ? `Sold out ${soldOutAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Sold out'}</Settled>}
                  press={(
                    <ActionWord onClick={() => handleReactivate(product)} disabled={busy}>
                      {busy && <Loader2 size={11} className="mr-1.5 animate-spin" aria-hidden />}
                      Reactivate
                    </ActionWord>
                  )}
                />
              );
            })
          )}

          {sub === 'log' && (
            logsLoading ? <Quiet>Fetching logs...</Quiet>
            : logs.length === 0 ? (
              <li className="flex flex-col items-center px-3 py-8">
                <span className={`${NOTE} text-ui-15`}>No activity recorded yet.</span>
                {(logAction || logSearch) && <ActionWord onClick={clearLogFilters}>Clear filters</ActionWord>}
              </li>
            ) : (
              <>
                {logs.map((log: any) => (
                  <IndexRow
                    key={log.id}
                    {...tileDay(log.created_at)}
                    ground={LOG_GROUND[log.action] ?? 'Oolong'}
                    name={ACTION_LABEL(log.action)}
                    note={log.details}
                    figure={<span className="font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">{log.user_email || 'System'}</span>}
                    state={<Settled dim>{timeOf(log.created_at)}</Settled>}
                  />
                ))}
                <Pager offset={logOffset} total={logsTotal} label="log" onOffset={setLogOffset} />
              </>
            )
          )}

          {sub === 'stock' && (
            ledgerLoading ? <Quiet>Loading ledger...</Quiet>
            : ledgerEntries.length === 0 ? <Quiet>No stock movements recorded.</Quiet>
            : (
              <>
                {ledgerEntries.map((entry: any) => {
                  const added = entry.delta > 0;
                  const before = entry.balance_after - entry.delta;
                  return (
                    <IndexRow
                      key={entry.id}
                      {...tileDay(entry.created_at)}
                      ground={typeById.get(entry.product_id) ?? 'Oolong'}
                      name={entry.product_name || entry.product_id || 'Unknown'}
                      nameLink={toStock(entry.product_id)}
                      note={<>
                        {[timeOf(entry.created_at), REASON_LABELS[entry.reason] || entry.reason].filter(Boolean).join(' \u00b7 ')}
                        {entry.source_invoice_number && (
                          <>
                            <Dot />
                            <Button variant="plain" type="button" title="Open the order"
                              onClick={() => navigate(`/admin/orders?search=${encodeURIComponent(entry.source_invoice_number)}`)}
                              className="num not-italic text-tea-text-sec underline decoration-tea-text-dim underline-offset-2 hover:text-tea-gold-lt focus:outline-none focus-visible:text-tea-gold-lt">
                              {entry.source_invoice_number}
                            </Button>
                          </>
                        )}
                        <Dot />{entry.user_email || 'System'}
                      </>}
                      figure={<Figure>{added ? 'Added' : 'Removed'} {grams(Math.abs(entry.delta))} g</Figure>}
                      state={<Figure quiet>{grams(before)} → {grams(entry.balance_after)} g</Figure>}
                    />
                  );
                })}
                <Pager offset={ledgerOffset} total={ledgerTotal} label="stock ledger" onOffset={setLedgerOffset} />
              </>
            )
          )}
        </IndexFrame>
      </div>
    </div>
  );
};
