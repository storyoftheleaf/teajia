import '../../styles/manage-rooms.css';
import React, { useState } from 'react';
import { Check } from 'lucide-react';
import type { CompassDecision, TeaCompassEntry } from './types';
import { entryIsRejected, restoreRejectedPatch } from './types';

const OPTIONS: Array<{ value: CompassDecision; label: string }> = [
  { value: 'considering', label: 'Considering' },
  { value: 'selected', label: 'Selected' },
  { value: 'passed_on', label: 'Passed on' },
];

/**
 * Where the tea stands: three words in one thin frame, the same frame TeaFace
 * uses for Pass · Sample · Buy. The chosen word is gold.
 */
export const DecisionControl: React.FC<{
  value?: CompassDecision | null;
  onChange: (value: CompassDecision | null) => void;
  compact?: boolean;
}> = ({ value, onChange }) => (
  <div
    className="mx-4 grid grid-cols-3 overflow-hidden rounded border border-tea-border"
    role="radiogroup"
    aria-label="Sourcing decision"
    data-testid="curate-decision-control"
    data-visual-control="segmented"
  >
    {OPTIONS.map((option, i) => (
      <button
        type="button"
        role="radio"
        aria-checked={value === option.value}
        key={option.value}
        onClick={() => onChange(value === option.value ? null : option.value)}
        className={`min-h-tap min-w-0 px-1 font-mono text-ui-11 uppercase tracking-[0.12em] transition-colors ${i ? 'border-l border-tea-border' : ''} ${
          value === option.value ? 'bg-tea-gold/15 text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'
        }`}
        data-curate-action
      >
        <span data-decision-rail className="block truncate">{option.label}</span>
      </button>
    ))}
  </div>
);

// ─── The Reject and Want pair (todo/ux-upgrade/curate-redesign.md, the pair) ─

/** A tea's answer: no answer yet is what Considering was. */
export type PairAnswer = 'want' | 'reject' | null;

export const PAIR_WORDS = { reject: 'Reject', want: 'Want' } as const;

type PairTea = Pick<TeaCompassEntry, 'decision' | 'status'>;

/** Where the tea stands, as the pair shows it. */
export function pairAnswerOf(entry: PairTea): PairAnswer {
  if (entryIsRejected(entry)) return 'reject';
  return entry.decision === 'selected' ? 'want' : null;
}

/** The change one answer makes. Clearing a Reject restores the tea as Restore does. */
export function pairPatch(entry: PairTea, next: PairAnswer): Partial<TeaCompassEntry> {
  if (next === 'want') return { decision: 'selected', ...(entry.status === 'pass' ? { status: 'noted' as const } : {}) };
  if (next === 'reject') return { decision: 'passed_on' };
  return entryIsRejected(entry) ? restoreRejectedPatch(entry) : { decision: 'considering' };
}

/** The reason, kept in the notes as today: "Rejected (date): reason". */
export function rejectReasonNotes(notes: string | undefined, reason: string): string {
  const text = notes || '';
  return `${text}${text ? '\n\n' : ''}Rejected (${new Date().toISOString().slice(0, 10)}): ${reason.trim()}`;
}

/**
 * Reject on the left, Want on the right, in one thin frame. Neither lit is no
 * answer yet; tapping a lit word clears it. After a tap the row stays and says
 * so in one quiet line under it ("Rejected. Undo. Add a reason"), which is
 * WaitingRow's own behaviour; a row that already says it (`quiet={false}`)
 * draws the words only. `look` is one of the three looks Adrian picks from.
 */
export function DecisionPair({ value, onChange, onAddReason, look = 1, full = false, quiet = true, note, disabled = false, label = 'Want or reject', testId = 'decision-pair', have }: {
  value: PairAnswer;
  onChange: (next: PairAnswer) => void | Promise<void>;
  /** Opens today's "Reject tea" sheet for a reason. */
  onAddReason?: () => void;
  look?: 1 | 2 | 3;
  full?: boolean;
  quiet?: boolean;
  /** A word the row keeps in the quiet line until something is tapped (Sample ready). */
  note?: string | null;
  disabled?: boolean;
  label?: string;
  testId?: string;
  /** The third word, Have: lit once the tea is held (in Stock), and tapping it
   *  opens where it is kept. Wanting, not wanting, then getting it (Adrian,
   *  2026-12-15). Not an answer: it is read from the tea, never set here. */
  have?: { lit: boolean; onOpen: () => void; busy?: boolean };
}) {
  const [after, setAfter] = useState<{ done: PairAnswer; previous: PairAnswer } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const run = async (next: PairAnswer, record: boolean) => {
    if (busy) return;
    setBusy(true); setFailure('');
    try {
      await onChange(next);
      setAfter(record ? { done: next, previous: value } : null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Could not save. Try again.');
    } finally { setBusy(false); }
  };
  const word = (answer: 'reject' | 'want') => (
    <button type="button" key={answer} aria-pressed={value === answer} disabled={disabled || busy}
      className="decision-pair-word tap-target" data-answer={answer}
      onClick={() => void run(value === answer ? null : answer, true)}>
      {look === 3 && value === answer && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
      {PAIR_WORDS[answer]}
    </button>
  );
  const said = after ? after.done === 'reject' ? 'Rejected.' : after.done === 'want' ? 'Wanted.' : 'Cleared.' : null;
  return (
    <div className={`decision-pair-wrap ${full ? 'w-full' : ''}`} data-testid={testId}>
      <div role="group" aria-label={label} className={`decision-pair ${full ? 'decision-pair-full' : ''}`} data-look={look}>
        {word('reject')}
        {word('want')}
        {have && <button type="button" aria-pressed={have.lit} disabled={disabled || have.busy}
          className="decision-pair-word tap-target" data-answer="have" onClick={have.onOpen}
          aria-label={have.lit ? 'Have: open it in Stock' : 'Have: add it to Stock'}>
          {look === 3 && have.lit && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
          Have
        </button>}
      </div>
      {quiet && (failure || said || note) && (
        <p className="decision-pair-line text-ui-12 text-tea-text-sec" role={failure ? 'alert' : 'status'}>
          {failure || said || note}
          {!failure && after && <>
            {' '}<button type="button" className="tap-target decision-pair-link" disabled={busy} onClick={() => void run(after.previous, false)}>Undo</button>
            {after.done === 'reject' && onAddReason && <>{' '}<button type="button" className="tap-target decision-pair-link" onClick={onAddReason}>Add a reason</button></>}
          </>}
        </p>
      )}
    </div>
  );
}
