import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Loader2, ChevronLeft, ChevronRight, ArrowUpRight, ArrowDownRight } from 'lucide-react';

interface StockLedgerPanelProps {
  productId: string;
  productName: string;
  onClose?: () => void;
  /** Show only the newest few, newest first, with hand lines set apart and a
   *  way to the whole ledger (Change stock's right column, Adrian 2026-12-17). */
  recent?: number;
  onSeeAll?: () => void;
}

const REASON_LABELS: Record<string, string> = {
  FULFILLMENT: 'Sale',
  VOID: 'Void Restore',
  MANUAL_ADJUST: 'Manual',
  PURCHASE_RECEIPT: 'Received',
  IMPORT: 'Import',
  CREATION: 'Created',
  WASTE: 'Waste',
  SAMPLE: 'Sample',
  SAMPLE_USE: 'Sample use',
  GIFT: 'Gift',
  RETURN: 'Return',
  RECOUNT: 'Recount',
  TRANSFER: 'Transfer',
  RECEIPT: 'Received',
  PERSONAL: 'Personal',
  UNDO: 'Undo',
};

/**
 * Who moved the stock (Adrian, 2026-12-17: "hand counts and adjustments that I
 * put in there and then there's computer additions and removals"). By hand:
 * what a person records in Change stock. By the site: sales, voids, arrivals,
 * imports and new records.
 */
const SITE_REASONS = new Set(['FULFILLMENT', 'VOID', 'PURCHASE_RECEIPT', 'IMPORT', 'CREATION', 'SAMPLE']);
export const byHand = (reason: string) => !SITE_REASONS.has(reason);
type Who = 'all' | 'hand' | 'site';
const WHO_LABEL: Record<Who, string> = { all: 'All', hand: 'By hand', site: 'By the site' };

export const StockLedgerPanel: React.FC<StockLedgerPanelProps> = (props) => {
  if (props.recent) return <RecentStockLines productId={props.productId} count={props.recent} onSeeAll={props.onSeeAll} />;
  return <FullStockLedger {...props} />;
};

const dateOf = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The latest few changes: what, the note, the balance it left, the change and day. Hand lines carry a filled dot on a one-step lighter row; the site's a hollow ring. */
const RecentStockLines: React.FC<{ productId: string; count: number; onSeeAll?: () => void }> = ({ productId, count, onSeeAll }) => {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['stock_ledger', productId, 20, 0],
    enabled: !!productId,
    queryFn: () => api.stockLedger.list(productId, 20, 0),
  });
  const entries = (Array.isArray(data?.entries) ? data.entries : []).slice(0, count);
  const total = data?.total || 0;
  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h4 className="text-ui-11 uppercase tracking-[0.12em] text-tea-text-sec">Recently</h4>
        <span className="flex items-center gap-3 text-ui-11 text-tea-text-sec">
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-tea-gold" />By hand</span>
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2 w-2 rounded-full border border-tea-text-sec" />By the site</span>
        </span>
      </div>
      {isLoading ? <div className="py-6 text-center text-tea-text-sec"><Loader2 className="animate-spin inline" size={16} /></div>
        : isError ? <div role="alert" className="py-4 text-ui-12 text-tea-text-sec">Stock history could not be loaded. <button type="button" onClick={() => void refetch()} className="tap-target underline">Try again</button></div>
        : entries.length === 0 ? <p className="py-6 text-ui-12 text-tea-text-sec">No changes recorded yet.</p>
        : <div className="space-y-1.5">
          {entries.map((entry: any) => {
            const hand = byHand(entry.reason);
            const unitLabel = entry.movement_unit === 'unit' || entry.unit === 'unit' ? ' units' : 'g';
            const delta = Number(entry.delta);
            const reference = entry.source_invoice_number || entry.reference;
            return (
              <article key={entry.id} className={`flex items-start gap-3 rounded-md px-3 py-2.5 ${hand ? 'bg-tea-surface' : ''}`}>
                <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${hand ? 'bg-tea-gold' : 'border border-tea-text-sec'}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-ui-13 text-tea-text">{REASON_LABELS[entry.reason] || entry.reason}<span className="sr-only">, {hand ? 'by hand' : 'by the site'}</span></div>
                  {(entry.note || reference) && <div className="truncate text-ui-12 text-tea-text-sec">{[entry.note, reference].filter(Boolean).join(' · ')}</div>}
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-serif text-ui-18 text-tea-text tabular-nums">{entry.balance_after}<span className="text-ui-11 text-tea-text-sec">{unitLabel}</span></div>
                  <div className="text-ui-11 text-tea-text-sec tabular-nums">{delta > 0 ? '+' : '−'}{Math.abs(delta)}{unitLabel} · {dateOf(entry.created_at)}</div>
                </div>
              </article>
            );
          })}
        </div>}
      {onSeeAll && total > 0 && <div className="mt-auto flex items-baseline justify-between border-t border-tea-border pt-3 text-ui-12 text-tea-text-sec">
        <span>{total > count ? `The latest ${count} of ${total}` : ''}</span>
        <button type="button" onClick={onSeeAll} className="tap-target underline decoration-tea-border underline-offset-2 hover:text-tea-text">All history</button>
      </div>}
    </div>
  );
};

const FullStockLedger: React.FC<StockLedgerPanelProps> = ({
  productId, productName, onClose,
}) => {
  const navigate = useNavigate();
  const [offset, setOffset] = useState(0);
  const [who, setWho] = useState<Who>('all');
  const limit = 20;
  React.useEffect(() => setOffset(0), [productId]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['stock_ledger', productId, limit, offset],
    enabled: !!productId,
    queryFn: () => api.stockLedger.list(productId, limit, offset),
  });

  const entries = (data?.entries || []).filter((entry: any) => who === 'all' || (who === 'hand') === byHand(entry.reason));
  const total = data?.total || 0;
  const hasNext = offset + limit < total;
  const hasPrev = offset > 0;

  return (
    <div className="inset-panel p-4">
      <div className="flex items-center justify-between mb-3">
        {onClose && (
          <button onClick={onClose} className="text-xs text-tea-text-sec active:text-tea-text transition-colors py-1.5 px-3 -ml-3 rounded-xl">Close</button>
        )}
        <h4 className="text-ui-13 uppercase tracking-[0.1em] text-tea-text-sec font-medium">Stock history</h4>
        {onClose && <div className="w-12" />}
      </div>
      <p className="text-sm text-tea-text font-serif mb-3">{productName}</p>
      <div role="group" aria-label="Who moved the stock" className="mb-3 flex flex-wrap gap-1.5">
        {(Object.keys(WHO_LABEL) as Who[]).map(key => <button key={key} type="button" aria-pressed={who === key} onClick={() => setWho(key)}
          className={`tap-target rounded-md border px-2.5 text-ui-11 transition-colors ${who === key ? 'border-tea-gold bg-tea-accent-sub text-tea-text' : 'border-tea-border text-tea-text-sec hover:text-tea-text'}`}>{WHO_LABEL[key]}</button>)}
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-tea-text-sec"><Loader2 className="animate-spin inline" size={16} /></div>
      ) : isError ? (<div role="alert" className="py-4 text-ui-12 text-tea-text-sec">Stock history could not be loaded. <button type="button" onClick={() => void refetch()} className="tap-target underline">Try again</button></div>) : entries.length === 0 ? (
        <div className="py-6 text-center text-tea-text-sec text-xs font-serif italic">No stock movements recorded.</div>
      ) : (
        <>
          <div className="space-y-1.5 max-h-[40vh] overflow-y-auto custom-scrollbar">
            {entries.map((entry: any) => {
              const isPositive = entry.delta > 0;
              const before = entry.balance_before ?? Number(entry.balance_after) - Number(entry.delta);
              const reference = entry.source_invoice_number || entry.reference;
              const isUnits = entry.movement_unit === 'unit' || entry.unit === 'unit';
              const unitLabel = isUnits ? ' units' : 'g';
              const ariaUnit = isUnits ? 'units' : 'grams';
              return (
                <article key={entry.id} className="py-2 border-b border-tea-border last:border-0">
                  <div className="flex flex-wrap items-center gap-2">
                  <div className={`flex items-center gap-0.5 w-16 shrink-0 ${isPositive ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
                    {isPositive ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                    <span className="text-ui-11 num font-medium">
                      {isPositive ? '+' : ''}{entry.delta}{unitLabel}
                    </span>
                  </div>
                  <span className="text-ui-11 text-tea-text-sec num shrink-0" aria-label={`Balance ${before} ${ariaUnit} to ${entry.balance_after} ${ariaUnit}`}>{before}{unitLabel} → {entry.balance_after}{unitLabel}</span>
                  <span className="badge-status badge-status-default text-ui-11">
                    {REASON_LABELS[entry.reason] || entry.reason}
                  </span>
                  <span className="text-ui-10 uppercase tracking-[0.08em] text-tea-text-dim">{byHand(entry.reason) ? 'by hand' : 'by the site'}</span>
                  {entry.batch_label && entry.batch_label !== 'Unsorted' && (
                    <span className="text-ui-10 text-tea-gold-lt truncate max-w-[7rem]" title={entry.batch_label}>
                      {entry.batch_label}
                    </span>
                  )}
                  {reference && entry.source_invoice_id && (
                    <button
                      onClick={() => navigate(`/admin/orders?search=${encodeURIComponent(reference)}`)}
                      className="text-ui-10 text-tea-text-sec hover:text-tea-gold num truncate transition-colors"
                    >
                      {reference}
                    </button>
                  )}
                  {reference && !entry.source_invoice_id && <span className="text-ui-10 text-tea-text-sec">{reference}</span>}
                  <span className="text-ui-11 text-tea-text-sec ml-auto shrink-0">
                    {new Date(entry.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                  </div>
                  {(entry.note || entry.user_email || entry.actor_email) && (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-ui-11 text-tea-text-sec">
                      {(entry.user_email || entry.actor_email) && <span>{entry.user_email || entry.actor_email}</span>}
                      {entry.note && <span className="text-tea-text">{entry.note}</span>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {total > limit && (
            <div className="flex items-center justify-between mt-3 pt-2 border-t border-tea-border">
              <span className="text-xs text-tea-text-sec">{offset + 1}–{Math.min(offset + limit, total)} of {total}</span>
              <div className="flex gap-1">
                <button
                  aria-label="Previous stock history page"
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                  disabled={!hasPrev}
                  className="p-2.5 text-tea-text-sec hover:text-tea-text disabled:opacity-50 transition-colors"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  aria-label="Next stock history page"
                  onClick={() => setOffset(offset + limit)}
                  disabled={!hasNext}
                  className="p-2.5 text-tea-text-sec hover:text-tea-text disabled:opacity-50 transition-colors"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
