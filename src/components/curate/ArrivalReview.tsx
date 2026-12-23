import { useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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

const what = (receipt: CuratePurchaseReceipt) => `${receipt.quantity.toLocaleString()} ${receipt.unit === 'g' ? 'g' : receipt.quantity === 1 ? 'piece' : 'pieces'}${receipt.purpose === 'sample' ? ', a sample' : ''}`;

type Decision = 'accepted' | 'rejected';
interface LineState { busy?: boolean; done?: Decision; failure?: string }

function ArrivalLine({ receipt, state, decide }: {
  receipt: CuratePurchaseReceipt;
  state?: LineState;
  decide: (decision: Decision) => void;
}) {
  const status = state?.done ?? receipt.status;
  const failure = state?.failure;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-tea-border py-3" data-testid="arrival-line">
      <span className="min-w-0">
        <span className="block text-ui-16 text-tea-text break-words">{receipt.tea_name || receipt.product_name || 'A tea'}</span>
        <span className="block text-ui-12 text-tea-text-sec" role={failure ? 'alert' : undefined}>
          {failure || [receipt.vendor_name, what(receipt)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {status !== 'pending' ? <span className="text-ui-13 text-tea-text-sec" role="status">{status === 'accepted' ? 'In Stock' : 'Rejected'}</span>
        : <span className="flex flex-wrap items-center gap-2">
          <Button variant="quiet" size="sm" type="button" className="tap-target" disabled={state?.busy} onClick={() => decide('rejected')}>Reject</Button>
          <Button variant="secondary" size="sm" type="button" className="tap-target" disabled={state?.busy} onClick={() => decide('accepted')}>Approve</Button>
        </span>}
    </li>
  );
}

/** The sheet, for whatever the address names. `orderLines` gives the Library
 *  card ids on each order, so an order's arrivals can be found. `onOrderDone`
 *  runs once an order has no arrival left waiting. */
interface ArrivalReviewProps {
  /** Which door this copy serves, so two doors on one page never both open. */
  accepts: ArrivalScope['kind'];
  orderLines?: (orderId: string) => readonly string[];
  onOrderDone?: (orderId: string) => Promise<void>;
}

export function ArrivalReview({ accepts, ...props }: ArrivalReviewProps) {
  const step = useArrivalStep();
  const scope = step.scope?.kind === accepts ? step.scope : null;
  return <ArrivalVisit key={scope ? arrivalParam(scope) : ''} scope={scope} close={step.close} {...props} />;
}

function ArrivalVisit({ scope, close, orderLines, onOrderDone }: Omit<ArrivalReviewProps, 'accepts'> & {
  scope: ArrivalScope | null;
  close: () => void;
}) {
  const purchases = useLibraryPurchases();
  const { anchor, onScreen } = useOnScreen(scope);
  const queryClient = useQueryClient();
  const completion = useMutation({ mutationFn: onOrderDone, retry: false });
  const updateEntry = useTeaCompassStore(s => s.updateEntry);
  // A refresh can remount the drawer contents or remove the received order
  // from In process. Keep each line's result and lock for this open visit.
  const [states, setStates] = useState(new Map<string, LineState>());
  const latest = useRef(states);
  const record = (id: string, state: LineState) => {
    // Two requests can finish before React renders either result.
    latest.current = new Map(latest.current).set(id, state);
    setStates(latest.current);
  };
  const teas = new Set(!scope ? [] : scope.kind === 'tea' ? [scope.entryId] : orderLines?.(scope.orderId) ?? []);
  const lines = purchases.receiptProposals.filter(receipt => states.get(receipt.id)?.done
    || (receipt.status === 'pending' && receipt.compass_entry_id && teas.has(receipt.compass_entry_id)));
  const decide = async (receipt: CuratePurchaseReceipt, decision: Decision) => {
    const previous = latest.current.get(receipt.id);
    if (previous?.busy || previous?.done) return;
    record(receipt.id, { busy: true });
    try {
      if (decision === 'accepted') {
        await api.compass.acceptReceiptProposal(receipt.id);
        if (receipt.compass_entry_id && receipt.purpose !== 'sample') updateEntry(receipt.compass_entry_id, { status: 'in_stock' });
      } else {
        await api.compass.rejectReceiptProposal(receipt.id);
      }
    } catch (error) {
      record(receipt.id, { failure: plainFailure(error, decision === 'accepted' ? 'Approving' : 'Rejecting') });
      return;
    }
    record(receipt.id, { done: decision });
    void queryClient.invalidateQueries({ queryKey: ['library-purchase-history'] });
    void queryClient.invalidateQueries({ queryKey: LIBRARY_RECEIPTS_KEY });
    void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.arriving });
    if (scope?.kind === 'order' && onOrderDone && lines.every(line => latest.current.get(line.id)?.done)) {
      completion.mutate(scope.orderId);
    }
  };
  const title = scope?.kind === 'order' ? 'What came in this order' : 'What came';
  return <>
    <span ref={anchor} aria-hidden="true" className="block h-0 w-0" />
    <BottomSheet open={!!scope && onScreen} onOpenChange={open => { if (!open) close(); }} title={title}>
      <div data-testid="arrival-review">
        {purchases.isLoading ? <p role="status" className="py-4 text-ui-13 text-tea-text-sec">Reading the arrivals…</p>
          : lines.length === 0 ? <p className="py-4 text-ui-13 text-tea-text-sec">Nothing here is waiting for your yes.</p>
            : <ul>{lines.map(receipt => <ArrivalLine key={receipt.id} receipt={receipt} state={states.get(receipt.id)} decide={decision => void decide(receipt, decision)} />)}</ul>}
        {completion.isPending && <p role="status" className="py-3 text-ui-13 text-tea-text-sec">Updating the order…</p>}
        {scope?.kind === 'order' && completion.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <p role="alert" className="text-ui-13 text-tea-text">{plainFailure(completion.error, 'Updating the order')}</p>
            <Button variant="secondary" size="sm" type="button" className="tap-target ml-auto" onClick={() => completion.mutate(scope.orderId)}>Retry order update</Button>
          </div>
        )}
      </div>
    </BottomSheet>
  </>;
}
