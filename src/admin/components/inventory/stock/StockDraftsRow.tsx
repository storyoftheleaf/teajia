import { useState } from 'react';
import { api } from '../../../../lib/api';
import type { Product } from '../../../types';

type Triage = '' | 'review' | 'ready';
type Props = {
  drafts: readonly Product[];
  ready: readonly Product[];
  triage: Triage;
  onTriage: (value: Triage) => void;
  /** Reloads the list once the ready drafts are Active. */
  onActivated: () => void;
};

/** Stock's Drafts view: all, to review, ready, and Activate for the ready ones
 *  (it came over from the Drafts page when Drafts became a chip in Stock,
 *  Adrian 2026-12-20). */
export function StockDraftsRow({ drafts, ready, triage, onTriage, onActivated }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const activate = async () => {
    if (busy || ready.length === 0) return;
    setBusy(true);
    setProblem('');
    // allSettled: one failed request must not hide the ones that went through.
    const results = await Promise.allSettled(ready.map(product => api.products.updateByDomain(product.id, { status: 'Active' })));
    const failed = results.filter(result => result.status === 'rejected').length;
    if (failed > 0) setProblem(`${failed} of ${results.length} didn't go through, check your connection and activate again.`);
    onActivated();
    setBusy(false);
  };
  return <div role="group" aria-label="Draft review" className="flex shrink-0 flex-wrap items-center gap-x-3 border-b border-tea-border px-4">
    {([['', 'All drafts', drafts.length], ['review', 'To review', drafts.length - ready.length], ['ready', 'Ready', ready.length]] as const).map(([value, label, count]) => (
      <button type="button" key={label} aria-pressed={triage === value} onClick={() => onTriage(value)}
        className={`min-h-tap text-ui-12 ${triage === value ? 'font-semibold text-tea-text' : 'text-tea-text-sec hover:text-tea-text'}`}
      >{label} <span className="text-tea-text-dim">{count}</span></button>
    ))}
    {ready.length > 0 && <button type="button" onClick={() => { void activate(); }} disabled={busy} className="tap-target ml-auto text-ui-12 text-tea-gold hover:text-tea-gold-lt disabled:opacity-50">{busy ? 'Activating…' : `Activate ${ready.length} ready`}</button>}
    {problem && <span role="alert" className="text-ui-11 text-tea-error">{problem}</span>}
  </div>;
}
