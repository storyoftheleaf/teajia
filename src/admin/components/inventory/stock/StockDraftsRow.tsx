import { useActivateDrafts } from '../../../hooks/useActivateDrafts';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../../components/shared/Button';
import { withParam } from '../helpers';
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
  const { busy, problem, activate } = useActivateDrafts(ready, onActivated);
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

/** The lists kept at the end of Stock's filters: Notes (only while a tea holds a
 *  note not used yet) and To write (only while a tea is on the writing list),
 *  each whole, wherever its teas stand, and Drafts. */
export type StockListView = 'notes' | 'write' | 'drafts';
export function StockListChips({ open, notes, toWrite, drafts }: { open: StockListView | null; notes: number; toWrite: number; drafts: number }) {
  const [, setParams] = useSearchParams();
  const chip = (view: StockListView, label: string, count: number) => <Button variant="plain" type="button" className="stock-drafts-chip" aria-pressed={open === view}
    onClick={() => setParams(current => {
      const next = withParam(withParam(current, 'view', open === view ? null : view), 'triage', null);
      return view === 'drafts' ? next : withParam(next, 'place', null);
    })}>{label} <span>{count}</span></Button>;
  return <>{(notes > 0 || open === 'notes') && chip('notes', 'Notes', notes)}{toWrite > 0 && chip('write', 'To write', toWrite)}{chip('drafts', 'Drafts', drafts)}</>;
}
