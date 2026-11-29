import { useState, type ReactNode } from 'react';
import { Button } from '../shared/Button';
import { useSampleCartStore, type SampleCartItem } from '../../samples/sampleCartStore';
import { SAMPLE_LIST_GRAMS } from '../samples/SampleCartPanel';

/**
 * The redesign's Sample panel, the same in Source and the tea panel: "Ask for
 * one" puts the tea on the Sample list with its gram chips; "It is here"
 * records the sample in hand at once, with no weight (no grams is unknown,
 * never a made-up weight), and `weigh` offers the optional weighing after.
 */
export function SampleChoice({ item, inHand, onItIsHere, weigh }: {
  item: Omit<SampleCartItem, 'grams'>;
  /** The sample is already recorded as here. */
  inHand: boolean;
  onItIsHere: () => void;
  /** Optional: what follows "It is here", such as weighing it for Stock. */
  weigh?: ReactNode;
}) {
  const listed = useSampleCartStore(s => s.items.find(i => i.id === item.id));
  const addItem = useSampleCartStore(s => s.addItem);
  const updateGrams = useSampleCartStore(s => s.updateGrams);
  const removeItem = useSampleCartStore(s => s.removeItem);
  const [shown, setShown] = useState<'ask' | 'here' | null>(listed ? 'ask' : inHand ? 'here' : null);
  return (
    <div className="space-y-2" data-testid="sample-choice">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Sample">
        <Button variant="secondary" type="button" aria-pressed={shown === 'ask'} onClick={() => { if (!listed) addItem(item); setShown('ask'); }}>
          {listed ? 'On Sample list' : 'Ask for one'}
        </Button>
        <Button variant="secondary" type="button" aria-pressed={shown === 'here'} onClick={() => { if (!inHand) onItIsHere(); setShown('here'); }}>
          {inHand ? 'Sample in hand' : 'It is here'}
        </Button>
      </div>
      {shown === 'ask' && listed && (
        <div className="flex flex-wrap items-center gap-1" aria-label="How much to ask for">
          {SAMPLE_LIST_GRAMS.map(g => (
            <button key={g} type="button" aria-pressed={listed.grams === g} onClick={() => updateGrams(item.id, g)}
              className={`tap-target min-h-tap rounded px-2 text-ui-12 tabular-nums ${listed.grams === g ? 'bg-tea-accent-sub text-tea-text' : 'text-tea-text-sec hover:text-tea-text'}`}>{g}g</button>
          ))}
          <button type="button" className="tap-target min-h-tap px-2 text-ui-12 text-tea-text-sec hover:text-tea-text" onClick={() => { removeItem(item.id); setShown(null); }}>Remove</button>
        </div>
      )}
      {shown === 'here' && <>
        <p className="text-ui-12 text-tea-text-sec" role="status">Sample in hand. Taste it when you like; it never has to be weighed.</p>
        {weigh}
      </>}
    </div>
  );
}
