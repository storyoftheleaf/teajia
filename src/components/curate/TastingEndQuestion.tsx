import { useState } from 'react';
import { Button } from '../shared/Button';
import { DecisionPair, type PairAnswer } from './DecisionControl';

/** The one row the tasting gains after Save (the redesign's Tasting): "Do you
 *  want it?", the pair and a quiet "Still deciding". One tap answers and leaves. When
 *  "Want to purchase this" was ticked, Want is already lit and one tap confirms it. */
export function TastingEndQuestion({ wantToPurchase, current, look, onAnswer, onNotYet }: {
  wantToPurchase: boolean;
  /** The tea's answer before this tasting. */
  current: PairAnswer;
  look: 1 | 2 | 3;
  onAnswer: (answer: PairAnswer) => void | Promise<void>;
  onNotYet: () => void;
}) {
  const shown: PairAnswer = current ?? (wantToPurchase ? 'want' : null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2" role="group" aria-label="Do you want it?">
      <span className="text-ui-14 text-tea-text">Do you want it?</span>
      <div className="flex items-center gap-2">
        <DecisionPair look={look} value={shown} quiet={false} disabled={busy} label="Do you want it?" testId="tasting-end-pair"
          onChange={async next => {
            // Tapping the lit word confirms it here rather than clearing it.
            const answer = next ?? shown;
            setBusy(true);
            try { await onAnswer(answer); } finally { setBusy(false); }
          }} />
        <Button variant="quiet" size="sm" type="button" className="tap-target" disabled={busy} onClick={onNotYet}>Still deciding</Button>
      </div>
    </div>
  );
}
