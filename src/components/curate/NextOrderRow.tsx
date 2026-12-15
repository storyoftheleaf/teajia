import '../../styles/manage-rooms.css';
import { useEffect, useState } from 'react';
import { BottomSheet } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { quoteWeightsFor } from './curateRedesign';
import { useOnScreen } from './ArrivalReview';
import { addToNextOrder, takeOffNextOrder, typedGrams, type NextOrderFacts, type OrderLegFacts } from './nextOrder';

const nameOf = (entry: TeaCompassEntry) => entry.givenName?.trim() || entry.name?.trim() || 'this tea';

/** A wanted tea's choices: how much of it, from Source's own weights for its
 *  form. Any other amount is typed in the sheet. */
export function WantedWeights({ entry, grams, onPick, onOther }: { entry: TeaCompassEntry; grams?: number; onPick: (grams: number | undefined) => void; onOther: () => void }) {
  return (
    <span className="next-order-weights" role="group" aria-label={`How much ${nameOf(entry)}, in grams`} data-testid="next-order-weights">
      {quoteWeightsFor(entry.form).map(weight => <Button key={weight} variant="plain" type="button" aria-pressed={grams === weight} aria-label={`${weight} grams`}
        onClick={() => onPick(grams === weight ? undefined : weight)}>{weight}</Button>)}
      <Button variant="plain" type="button" aria-label="Another amount" onClick={onOther}>Other</Button>
    </span>
  );
}

/** The wanted tea's one action: onto its supplier's next order, for the weight
 *  tapped. Just taken off an order, it offers to put that amount back instead. */
export function WantedAdd({ entry, grams, undoGrams }: { entry: TeaCompassEntry; grams?: number; undoGrams?: number }) {
  if (grams == null && undoGrams != null) return <Button variant="plain" type="button" className="next-order-add" onClick={() => { addToNextOrder(entry.id, undoGrams); }}>Undo</Button>;
  return <Button variant="plain" type="button" className="next-order-add" disabled={grams == null}
    onClick={() => { if (grams != null) addToNextOrder(entry.id, grams); }}>Add to next order</Button>;
}

/** A tea on the draft order comes off it. It stays wanted, and `onTakenOff` hears what it held so the card can offer Undo. */
export function TakeOffOrder({ entry, facts, onTakenOff }: { entry: TeaCompassEntry; facts: NextOrderFacts; onTakenOff: (grams: number | undefined) => void }) {
  return <Button variant="plain" type="button" className="next-order-word" onClick={() => { takeOffNextOrder(entry.id); onTakenOff(facts.grams); }}>Take it off</Button>;
}

/** An ordered tea's way here as a slim mark: supplier, boat, you, lit as far as the tea has come. The card's words say the same. */
export function OrderLegMark({ leg }: { leg: OrderLegFacts }) {
  return (
    <span className="order-leg-mark" data-reach={leg.reach} data-testid="order-leg-mark" aria-hidden="true">
      <i /><b /><i /><b /><i />
    </span>
  );
}

/** A landed tea's one action, where the Want and Reject pair was. */
export function ReviewLanded({ onReview }: { onReview: () => void }) {
  return <Button variant="plain" type="button" className="next-order-add" onClick={onReview}>Review</Button>;
}

/** The amount, typed or tapped, for a tea that is wanted or already on the draft order. */
export function OrderAmountSheet({ entry, facts, onClose }: { entry: TeaCompassEntry | null; facts: NextOrderFacts | null; onClose: () => void }) {
  const [draft, setDraft] = useState('');
  const onOrder = facts?.stage === 'next';
  const startAt = onOrder && facts?.grams != null ? String(facts.grams) : '';
  useEffect(() => { setDraft(startAt); }, [entry?.id, startAt]);
  const grams = typedGrams(draft);
  const { anchor, onScreen } = useOnScreen(entry?.id);
  return (<>
    <span ref={anchor} aria-hidden="true" className="block h-0 w-0" />
    <BottomSheet open={!!entry && onScreen} onOpenChange={open => { if (!open) onClose(); }} title="How much?" description={entry ? nameOf(entry) : undefined}>
      {entry && <form className="space-y-3 pb-4" data-testid="next-order-sheet" onSubmit={event => {
        event.preventDefault();
        if (grams == null) return;
        addToNextOrder(entry.id, grams);
        onClose();
      }}>
        <div className="library-weight-presets" role="group" aria-label="Weights">
          {quoteWeightsFor(entry.form).map(weight => <Button key={weight} variant="plain" type="button" aria-pressed={grams === weight} onClick={() => setDraft(String(weight))}>{weight.toLocaleString('en-US')} g</Button>)}
        </div>
        <label className="block text-ui-13 text-tea-text-sec">Grams
          <input aria-label="Grams" placeholder="Enter grams" inputMode="decimal" value={draft} onChange={event => setDraft(event.target.value)} className="input-field w-full min-h-tap px-3 text-ui-16" />
        </label>
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="quiet" type="button" className="tap-target" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" className="tap-target" disabled={grams == null}>{onOrder ? 'Save amount' : 'Add to next order'}</Button>
        </div>
      </form>}
    </BottomSheet>
  </>);
}
