import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../../components/shared/Button';
import { addToNextOrder, typedGrams } from '../../../../components/curate/nextOrder';
import type { TeaCompassEntry } from '../../../../components/curate/types';
import { useAppStore } from '../../../../lib/store';
import type { Product } from '../../../types';
import { effectivePurpose } from '../domain';
import { linkedEntryId, splitItemCode } from '../sampleRows';
import { putOnTheWay, refreshOnTheWay } from '../onTheWayActions';

/** A tea that can be put on the way: one on the shelf, one still in Samples, or both at once. */
export interface WayChoice { id: string; name: string; vendor: string; ware: boolean; product: Product | null; entryId: string | null }

/** Every tea once: the shelf's, then the ones only Curate knows. Bought leaf never joins a
 *  sample's own holding, so a sample is found by its Curate record. */
export function wayChoices(products: readonly Product[], entries: readonly TeaCompassEntry[], teaware: boolean): WayChoice[] {
  const shelf = products.filter(product => (product.type === 'Teaware') === teaware && product.status !== 'Archived' && effectivePurpose(product) !== 'sample')
    .map(product => ({ id: product.id, name: splitItemCode(product.givenName || product.productName).name || 'Unnamed tea', vendor: product.vendor?.trim() || '', ware: teaware, product, entryId: linkedEntryId(product, entries) }));
  const known = new Set(shelf.flatMap(choice => choice.entryId ?? []));
  return [...shelf, ...entries.filter(entry => (entry.category === 'teaware') === teaware && !known.has(entry.id))
    .map(entry => ({ id: entry.id, name: entry.shopName || entry.name || entry.chineseName || 'Unnamed tea', vendor: entry.vendorName?.trim() || '', ware: teaware, product: null, entryId: entry.id }))]
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Put a tea on the way (Adrian, 2026-12-23): find it, say how much, and whether it has left.
 *  Opened by a sample's own Order, it starts on the supplier's next order. */
export function WayAdd({ toOrder = false, choices, chosen, onChoose, onDone, say }: {
  /** Still to order: it starts on the supplier's next order. */
  toOrder?: boolean;
  choices: readonly WayChoice[]; chosen: WayChoice | null; onChoose: (id: string | null) => void;
  onDone: () => void; say: (message: string, type: 'success' | 'error') => void;
}) {
  const client = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const [words, setWords] = useState('');
  const [typed, setTypedText] = useState('');
  // Read until one is picked: a reload draws this before its tea has loaded.
  const [picked, setStepWord] = useState<'next' | 'ordered' | 'shipped' | null>(null);
  const step = picked ?? (toOrder && chosen?.entryId ? 'next' : 'ordered');
  const [busy, setBusy] = useState(false);
  // One key for one set of facts: a retry repeats it, a changed amount or step is a new ask.
  const tap = useRef(crypto.randomUUID());
  const setTyped = (value: string) => { tap.current = crypto.randomUUID(); setTypedText(value); };
  const setStep = (value: 'next' | 'ordered' | 'shipped') => { tap.current = crypto.randomUUID(); setStepWord(value); };
  const wanted = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = choices.filter(choice => wanted.every(word => `${choice.name} ${choice.vendor}`.toLowerCase().includes(word))).slice(0, 12);
  const amount = typedGrams(typed);
  const good = amount !== null && (!chosen?.ware || Number.isInteger(amount));

  const put = async () => {
    if (!chosen || !good || busy) return;
    if (step === 'next' && chosen.entryId) {
      if (!addToNextOrder(chosen.entryId, amount!, chosen.ware ? 'unit' : 'g')) { say('It could not be put on the order. Try again.', 'error'); return; }
      say(`${chosen.name} is on the next order.`, 'success');
      onDone();
      return;
    }
    setBusy(true);
    try {
      await putOnTheWay(chosen, amount!, step === 'shipped' ? 'shipped' : 'ordered', tap.current);
      await refreshOnTheWay(client, accountId).catch(() => {});
      say(`${chosen.name} is on the way.`, 'success');
      onDone();
    } catch (error) { say(error instanceof Error ? error.message : 'It could not be saved. Try again.', 'error'); setBusy(false); }
  };

  if (!chosen) return <div data-testid="way-add">
    <h2 className="stock-tea-rail-name">Put on the way</h2>
    <input autoFocus aria-label="Find a tea" placeholder="Which tea?" value={words} onChange={event => setWords(event.target.value)}
      className="mt-2 min-h-tap w-full border-b border-tea-border bg-transparent text-ui-16 text-tea-text outline-none placeholder:text-tea-text-sec focus:border-tea-gold" />
    <ul>{found.map(choice => <li key={choice.id} className="border-b border-tea-border">
      <button type="button" className="min-h-tap w-full py-2 text-left hover:text-tea-gold-lt" onClick={() => onChoose(choice.id)}>
        <span className="block break-words font-display text-ui-15 leading-snug text-tea-text">{choice.name}</span>
        {choice.vendor ? <span className="block text-ui-12 text-tea-text-sec">{choice.vendor}</span> : null}
      </button></li>)}</ul>
    {found.length ? null : <p className="py-4 text-ui-14 text-tea-text-sec">No tea by that name.</p>}
  </div>;

  return <form data-testid="way-add" onSubmit={event => { event.preventDefault(); void put(); }}>
    <h2 className="stock-tea-rail-name">{chosen.name}</h2>
    <label className="mt-3 flex min-h-tap items-baseline gap-2 border-b border-tea-border text-ui-14 text-tea-text-sec focus-within:border-tea-gold">
      <span className="flex-1">How much</span>
      <input autoFocus inputMode="decimal" value={typed} onChange={event => setTyped(event.target.value)} aria-label={`How much ${chosen.name} is coming`}
        className="num w-24 bg-transparent py-2 text-right text-ui-16 text-tea-text outline-none" />
      <span>{chosen.ware ? 'pc' : 'g'}</span>
    </label>
    <div role="group" aria-label="Where it is" className="stock-tea-rail-acts">
      {([...(chosen.entryId ? [['next', 'Next order'] as const] : []), ['ordered', 'Ordered'], ['shipped', 'Shipped']] as const).map(([value, label]) => <Button key={value} variant="chip" type="button" aria-pressed={step === value} onClick={() => setStep(value)}>{label}</Button>)}
    </div>
    <button type="submit" className="tea-sheet-next mt-4 w-full disabled:opacity-60" disabled={!good || busy}>{step === 'next' ? 'Put on the next order' : 'Put on the way'}</button>
    <Button variant="plain" type="button" className="tap-target mt-2 text-ui-13 text-tea-text-sec hover:text-tea-text" onClick={() => onChoose(null)}>Another tea</Button>
  </form>;
}
