import { useRef, useState } from 'react';
import type { Product } from '../../types';
import type { ListingEntry } from './useListingEntry';

type Gate = 'isPublic' | 'shownInShop';
type ListingStock = Pick<Product, 'status' | 'isPublic' | 'shownInShop' | 'ordersPaused'>;

export function stockPublicationState({ status, isPublic, shownInShop, ordersPaused }: ListingStock, canPublish: boolean): string {
  if (status === 'Archived') return 'Archived';
  if (status === 'Draft') return canPublish ? 'Private draft' : 'Private draft · details needed';
  if (!isPublic) return 'Private · listing off';
  if (!shownInShop) return 'Waiting for the shop owner';
  if (ordersPaused) return 'Visible · ordering paused';
  return status === 'Sold Out' ? 'Visible · sold out' : 'Visible to customers';
}

export function StockPublication({ product, isOwner, canList, canPublish, canShowWhileCountPending, problem, save, markReady, entry, listAnyway }: {
  product: ListingStock;
  isOwner: boolean;
  canList: boolean;
  canPublish: boolean;
  canShowWhileCountPending?: boolean;
  problem?: string | null;
  save: (gate: Gate, value: boolean) => Promise<void>;
  markReady: () => Promise<void>;
  /** Whether the tea's About this tea is written; listing waits for it. */
  entry?: ListingEntry | null;
  /** List it before its About this tea, on Adrian's own say. */
  listAnyway?: (gate: Gate | 'status') => Promise<void>;
}) {
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { isPublic, shownInShop, status } = product;
  const available = status === 'Active' || status === 'Sold Out';
  const visible = available && isPublic && shownInShop;


  const update = async (write: () => Promise<void>) => {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      await write();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save Shop visibility. Try again.');
    } finally {
      saving.current = false;
      setPending(false);
    }
  };

  // The switch that would put it in front of buyers waits for its About this tea.
  const activating = status === 'Draft' && canList && isPublic && shownInShop;
  const entryWait = !visible && (available || activating) && !!entry && entry.state !== 'written' && !!listAnyway;
  const liveGate: Gate | 'status' | null = activating ? 'status' : !isPublic && canList ? 'isPublic' : isPublic && !shownInShop && isOwner ? 'shownInShop' : null;
  const displayOnly = canShowWhileCountPending && isOwner && status === 'Active' && isPublic && !shownInShop;
  const action = (label: string, gate: Gate, value: boolean, primary = false) => (
    <button type="button"
      className={`tap-target min-h-tap rounded px-3 text-ui-13 disabled:cursor-not-allowed disabled:opacity-50 ${primary ? 'cta-solid' : 'text-tea-text-sec hover:text-tea-text'}`}
      disabled={pending || (value && ((!canPublish && !(gate === 'shownInShop' && displayOnly)) || !available))}
      onClick={() => void update(() => save(gate, value))}>
      {label}
    </button>
  );

  return (
    <section aria-label="Listing controls" className="w-full space-y-1.5 p-2">
      {pending && <p role="status" className="text-ui-13 text-tea-text-sec">Saving Shop visibility…</p>}
      {error && <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p>}
      {displayOnly && <p className="text-ui-12 text-tea-text-sec">Use Recount after weighing to open ordering.</p>}
      {!displayOnly && !visible && !pending && !error && (problem || status === 'Archived' || isPublic && !shownInShop && !isOwner || !isPublic && !canList) && (
        <p className="text-ui-12 text-tea-text-sec">
          {problem || (status === 'Archived' ? 'Restore the tea before listing it.'
            : isPublic ? 'Only a shop owner can make this listing visible.' : 'Someone with publishing access must enable this listing.')}
        </p>
      )}
      {entryWait && liveGate && !pending && (
        <div data-testid="listing-entry-wait" className="space-y-2 rounded border border-tea-border p-3">
          <p className="text-ui-13 text-tea-text">
            {entry!.state === 'requested'
              ? 'About this tea is being written. The tea goes on the shop by itself once it is ready.'
              : 'About this tea is not written yet. It is the part of the page that explains what the tea is, and it goes on before the tea does.'}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-x-2">
            <button type="button" className="tap-target min-h-tap rounded px-3 text-ui-13 text-tea-text-sec hover:text-tea-text"
              disabled={pending} onClick={() => void update(() => listAnyway!(liveGate))}>List it anyway</button>
            {entry!.state === 'missing' && <button type="button" className="tap-target min-h-tap rounded px-3 text-ui-13 cta-solid"
              disabled={pending} onClick={() => void update(entry!.request)}>Write it now</button>}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-x-2">
        {status === 'Draft' && canList && !(entryWait && activating) && (
          <button type="button" className="btn-primary tap-target"
            disabled={pending || !canPublish} onClick={() => void update(markReady)}>
            {isPublic && shownInShop ? 'Activate Shop listing' : 'Mark ready'}
          </button>
        )}
        {available && !isPublic && canList && !(entryWait && shownInShop) && action(shownInShop ? 'List in Shop' : 'Approve listing', 'isPublic', true, true)}
        {available && isPublic && !shownInShop && isOwner && !entryWait && action(displayOnly ? 'Show with ordering paused' : 'Show in this shop', 'shownInShop', true, true)}
        {visible && isOwner && action('Hide from this shop', 'shownInShop', false)}
        {isPublic && canList && action('Turn off listing', 'isPublic', false)}
        {!isPublic && shownInShop && isOwner && action('Hold at this shop', 'shownInShop', false)}
      </div>
    </section>
  );
}
