import { useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, type CuratePurchaseReceipt } from '../../lib/api';
import { useLibraryPurchases, LIBRARY_RECEIPTS_KEY } from '../../lib/libraryPurchaseState';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { useStepParam } from '../../hooks/useStepParam';
import { BottomSheet } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { AGENT_KEYS } from './AgentInbox';
import { plainFailure } from './plainFailure';

// One arrival sheet for every door (the Curate and Waiting plan, slice 10;
// Adrian, 2026-11-28, yes to question 7). Nothing is approved unseen: each
// tea that came is shown with what came, and approved or rejected on its own.
// A rejected arrival stays rejected, never deleted.
//
// The address holds what is open: `?arrival=tea:<entry id>` for one tea's
// arrivals, `?arrival=order:<order id>` for an order's lines.

export type ArrivalScope = { kind: 'tea'; entryId: string } | { kind: 'order'; orderId: string };

export function arrivalParam(scope: ArrivalScope): string {
  return scope.kind === 'tea' ? `tea:${scope.entryId}` : `order:${scope.orderId}`;
}

export function readArrivalParam(value: string): ArrivalScope | null {
  const [kind, ...rest] = value.split(':');
  const id = rest.join(':');
  if (!id) return null;
  return kind === 'tea' ? { kind: 'tea', entryId: id } : kind === 'order' ? { kind: 'order', orderId: id } : null;
}

/** Opens the sheet: a history step, so Back closes it. */
export function useArrivalStep() {
  const [value, setValue] = useStepParam('arrival', '');
  return { scope: value ? readArrivalParam(value) : null, open: (scope: ArrivalScope) => setValue(arrivalParam(scope)), close: () => setValue(null) };
}

/** The page can draw a part twice (phone and desktop). A sheet held by such a
 *  part opens only from the copy on screen: put `anchor` on an empty span beside it. */
export function useOnScreen(dep: unknown) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  useLayoutEffect(() => { setOnScreen(!!anchor.current && anchor.current.getClientRects().length > 0); }, [dep]);
  return { anchor, onScreen };
}

const settledThisVisit = new Map<string, Set<string>>();

const what = (receipt: CuratePurchaseReceipt) => `${receipt.quantity.toLocaleString()} ${receipt.unit === 'g' ? 'g' : receipt.quantity === 1 ? 'piece' : 'pieces'}${receipt.purpose === 'sample' ? ', a sample' : ''}`;

function ArrivalLine({ receipt, onSettled }: { receipt: CuratePurchaseReceipt; onSettled: () => void }) {
  const updateEntry = useTeaCompassStore(s => s.updateEntry);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'approved' | 'rejected' | null>(null);
  const [failure, setFailure] = useState('');
  const run = async (kind: 'approved' | 'rejected') => {
    setBusy(true); setFailure('');
    try {
      if (kind === 'approved') {
        await api.compass.acceptReceiptProposal(receipt.id);
        if (receipt.compass_entry_id && receipt.purpose !== 'sample') updateEntry(receipt.compass_entry_id, { status: 'in_stock' });
      } else {
        await api.compass.rejectReceiptProposal(receipt.id);
      }
      setDone(kind);
      onSettled();
    } catch (error) {
      setFailure(plainFailure(error, kind === 'approved' ? 'Approving' : 'Rejecting'));
    } finally { setBusy(false); }
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-tea-border py-3" data-testid="arrival-line">
      <span className="min-w-0">
        <span className="block text-ui-16 text-tea-text break-words">{receipt.tea_name || receipt.product_name || 'A tea'}</span>
        <span className="block text-ui-12 text-tea-text-sec" role={failure ? 'alert' : undefined}>
          {failure || [receipt.vendor_name, what(receipt)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {(done ?? (receipt.status === 'accepted' ? 'approved' : receipt.status === 'rejected' ? 'rejected' : null)) ? <span className="text-ui-13 text-tea-text-sec" role="status">{(done ?? (receipt.status === 'accepted' ? 'approved' : 'rejected')) === 'approved' ? 'In Stock' : 'Rejected'}</span>
        : <span className="flex flex-wrap items-center gap-2">
          <Button variant="quiet" size="sm" type="button" className="tap-target" disabled={busy} onClick={() => void run('rejected')}>Reject</Button>
          <Button variant="secondary" size="sm" type="button" className="tap-target" disabled={busy} onClick={() => void run('approved')}>Approve</Button>
        </span>}
    </li>
  );
}

/** The sheet, for whatever the address names. `orderLines` gives the Library
 *  card ids on each order, so an order's arrivals can be found. `onOrderDone`
 *  runs once an order has no arrival left waiting. */
export function ArrivalReview({ accepts, orderLines, onOrderDone }: {
  /** Which door this copy serves, so two doors on one page never both open. */
  accepts: ArrivalScope['kind'];
  orderLines?: (orderId: string) => readonly string[];
  onOrderDone?: (orderId: string) => void;
}) {
  const step = useArrivalStep();
  const scope = step.scope?.kind === accepts ? step.scope : null;
  const close = step.close;
  const purchases = useLibraryPurchases();
  const queryClient = useQueryClient();
  const { anchor, onScreen } = useOnScreen(scope);
  // A line settled while the sheet is open keeps its row and says what
  // happened, even if the page redraws the sheet; kept until it is closed.
  const key = scope ? arrivalParam(scope) : '';
  const settled = settledThisVisit.get(key) ?? new Set<string>();
  const teas = new Set(!scope ? [] : scope.kind === 'tea' ? [scope.entryId] : orderLines?.(scope.orderId) ?? []);
  const lines = (purchases.receiptProposals ?? []).filter(receipt => receipt.compass_entry_id && teas.has(receipt.compass_entry_id)
    && (receipt.status === 'pending' || settled.has(receipt.id)));
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['library-purchase-history'] });
    void queryClient.invalidateQueries({ queryKey: LIBRARY_RECEIPTS_KEY });
    void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.arriving });
  };
  const onSettled = (id: string) => {
    settledThisVisit.set(key, new Set([...settled, id]));
    refresh();
    if (scope?.kind === 'order' && lines.every(line => line.id === id || settled.has(line.id) || line.status !== 'pending')) onOrderDone?.(scope.orderId);
  };
  const title = scope?.kind === 'order' ? 'What came in this order' : 'What came';
  return <>
    <span ref={anchor} aria-hidden="true" className="block h-0 w-0" />
    <BottomSheet open={!!scope && onScreen} onOpenChange={open => { if (!open) { settledThisVisit.delete(key); close(); } }} title={title}>
      <div data-testid="arrival-review">
        {purchases.isLoading ? <p role="status" className="py-4 text-ui-13 text-tea-text-sec">Reading the arrivals…</p>
          : lines.length === 0 ? <p className="py-4 text-ui-13 text-tea-text-sec">Nothing here is waiting for your yes.</p>
            : <ul>{lines.map(receipt => <ArrivalLine key={receipt.id} receipt={receipt} onSettled={() => onSettled(receipt.id)} />)}</ul>}
      </div>
    </BottomSheet>
  </>;
}
