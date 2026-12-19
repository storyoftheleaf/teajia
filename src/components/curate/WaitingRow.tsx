import '../../styles/manage-rooms.css';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CardImage } from '../shared/CardImage';
import { TeaCard, TeaCardTitle, type TeaCardGuideStep } from '../tea/TeaCard';
import { Button } from '../shared/Button';
import { GROUP_TITLES, type WaitingGroupId } from '../../../shared/needsYou/kinds';
import { sharedStockRecordHref, type StockRecordPart } from '../../lib/sharedTeaRecord';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { plainFailure } from './plainFailure';
import { saveCompassEntry } from './saveCompassEntry';
import { useCurateRedesign } from './curateRedesign';
import { DecisionPair, rejectReasonNotes } from './DecisionControl';
import { RejectReasonSheet } from './RejectReasonSheet';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { orderAmountWords, type NextOrderFacts } from './nextOrder';

/** What a Waiting row knows besides the tea itself. */
export interface WaitingRowContext {
  supplier?: string;
  shortCode?: string | null;
  stockProductId?: string;
  /** The Stock tea's cost, for the cost group's one fact. */
  stockCost?: number | null;
  /** Optional: where a chosen tea stands with its supplier's next order. With it, the
   *  sentence asks how much is wanted instead of offering Stock. */
  order?: NextOrderFacts;
}

export interface WaitingRowHandlers {
  onOpen: (entry: TeaCompassEntry) => void;
  onTaste: (entryId: string) => void;
  /** Opens the arrival sheet for this tea. */
  onReview?: (entryId: string) => void;
  /** Opens the sheet that changes how much of this tea is on the next order. */
  onAmount?: (entryId: string) => void;
}

/** The one fact the step needs, on line 2 (the plan's table). */
export function waitingFact(group: WaitingGroupId, entry: TeaCompassEntry, context: WaitingRowContext): string {
  switch (group) {
    case 'arrival': return 'An arrival waits for your yes';
    case 'taste': return entry.sampleGrams ? `${entry.sampleGrams} g sample` : 'Sample in hand';
    case 'decide': {
      const score = entry.tasting?.quality ?? entry.tasting?.rating;
      return score != null ? `Scored ${score}` : 'Tasted';
    }
    case 'stock': return entry.priceAmount != null && entry.pricePerUnitGrams
      ? `${entry.priceCurrency} ${entry.priceAmount} for ${entry.pricePerUnitGrams} g` : 'Chosen';
    case 'amount': return 'No amount counted yet';
    case 'cost': return context.stockCost == null ? 'No cost yet' : 'Cost in, no bag weight';
    case 'entry': return 'No About this tea yet';
    case 'priced': return 'No price yet';
    case 'photo': return 'No photos yet';
    case 'public': return 'Not on the shop yet';
    default: return '';
  }
}

/** The guide line a tea's Library card wears in Waiting: the step it waits
 *  for as one fact, and the step's one action. Tasted teas are answered with
 *  the card's own Reject and Want pair, so the guide lights it and adds no word. */
export function waitingGuide({ entry, shown, now, context, handlers, sentence }: {
  entry: TeaCompassEntry;
  shown: WaitingGroupId;
  now: WaitingGroupId | null;
  context: WaitingRowContext;
  handlers: WaitingRowHandlers;
  /** Optional: say it as one plain sentence of what happened and what to do (the redesign). */
  sentence?: boolean;
}): TeaCardGuideStep {
  if (sentence) return waitingSentence(entry, now, context, handlers);
  // Under its own heading the line says who it is from and the one fact the
  // heading does not; once a tap has moved the tea on, it names the new step.
  const moved = now !== shown;
  const who = (fact?: string) => moved && now ? `Next: ${GROUP_TITLES[now]}` : [context.supplier, fact].filter(Boolean).join(' · ');
  if (entry.decision === 'passed_on' || entry.status === 'pass') return { fact: [context.supplier, 'Rejected'].filter(Boolean).join(' · ') };
  if (!now) return { fact: 'Nothing more waits on this tea' };
  const stockHref = context.stockProductId ? sharedStockRecordHref(context.stockProductId) : undefined;
  const partHref = (part: StockRecordPart) => context.stockProductId ? sharedStockRecordHref(context.stockProductId, part) : undefined;
  switch (now) {
    case 'arrival': return { fact: who(), word: 'Review arrival', onAct: handlers.onReview && (() => handlers.onReview!(entry.id)) };
    case 'taste': return { fact: who(waitingFact('taste', entry, context)), word: 'Taste it', onAct: () => handlers.onTaste(entry.id), lead: 'cup' };
    case 'decide': return { fact: moved ? who() : who(`${waitingFact('decide', entry, context)}. Want it?`), lead: 'pair' };
    case 'stock': return { fact: who(), word: 'Add to Stock', onAct: () => handlers.onOpen(entry) };
    case 'amount': return { fact: who(), word: 'Count it', href: stockHref };
    case 'cost': return { fact: who(waitingFact('cost', entry, context)), word: 'Add the cost', href: stockHref };
    case 'writeup': return { fact: who(), word: 'Write it up', href: partHref('story') };
    case 'entry': return { fact: who(), word: 'See Tea Wisdom', href: stockHref };
    case 'priced': return { fact: who(), word: 'Price it', href: partHref('price') };
    case 'photo': return { fact: who(), word: 'Add photos', href: partHref('tea') };
    case 'public': return { fact: who(), word: 'Publish', href: partHref('listed') };
    default: return { fact: who() };
  }
}

/** The day a tea was last tasted, as "28 Nov"; empty when no tasting carries a date. */
function tastedOn(entry: TeaCompassEntry): string {
  const date = entry.tastingHistory?.at(-1)?.date;
  const when = date ? new Date(date) : null;
  return when && !Number.isNaN(when.getTime()) ? when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
}

/** The guide line as one plain sentence (Adrian, 2026-11-30: "It says tasted
 *  ... it scored 8"): what happened to the tea, then what to do, the action
 *  as the gold words. A tasted tea is answered with the card's own pair. */
function waitingSentence(entry: TeaCompassEntry, now: WaitingGroupId | null, context: WaitingRowContext, handlers: WaitingRowHandlers): TeaCardGuideStep {
  const line = (fact: string, rest: Omit<TeaCardGuideStep, 'fact' | 'sentence'> = {}): TeaCardGuideStep => ({ fact, sentence: true, ...rest });
  if (entry.decision === 'passed_on' || entry.status === 'pass') return line('You rejected it.');
  if (!now) return line('Nothing more waits on this tea.');
  const stockHref = context.stockProductId ? sharedStockRecordHref(context.stockProductId) : undefined;
  const partHref = (part: StockRecordPart) => context.stockProductId ? sharedStockRecordHref(context.stockProductId, part) : undefined;
  switch (now) {
    case 'arrival': return line('An arrival is waiting for your yes.', { word: 'Review it.', onAct: handlers.onReview && (() => handlers.onReview!(entry.id)) });
    case 'taste': {
      const sample = entry.sampleGrams ? `The ${entry.sampleGrams} g sample` : 'The sample';
      return line(`${sample}${context.supplier ? ` from ${context.supplier}` : ''} is here.`, { word: 'Taste it.', onAct: () => handlers.onTaste(entry.id), lead: 'cup' });
    }
    case 'decide': {
      const on = tastedOn(entry);
      const score = entry.tasting?.quality ?? entry.tasting?.rating;
      return line(`You tasted it${on ? ` on ${on}` : ''}${score != null ? ` and gave it ${score}` : ''}. Want it or reject it?`, { lead: 'pair' });
    }
    case 'stock': {
      const order = context.order;
      if (!order) return line('You want it.', { word: 'Add it to Stock', tail: 'when it arrives.', onAct: () => handlers.onOpen(entry) });
      const from = order.supplier ?? context.supplier;
      if (order.stage === 'wanted') return line('You want it. How many grams for your next order?');
      if (order.stage === 'next') return line(`${orderAmountWords(order) || 'It is'} on your next ${from ? `${from} ` : ''}order.`, { word: 'Change it.', onAct: handlers.onAmount && (() => handlers.onAmount!(entry.id)) });
      // Where it is on its way here, once the shop has a route for the order.
      if (order.leg) {
        const review = handlers.onReview && (() => handlers.onReview!(entry.id));
        return order.leg.leg === 'landed' && review ? line('Landed,', { word: 'ready to review.', onAct: review }) : line(`${order.leg.words}.`);
      }
      return line(`Ordered${order.orderedOn ? ` on ${order.orderedOn}` : ''}${from ? ` from ${from}` : ''}.`, { word: 'Review it', tail: 'when it arrives.', onAct: handlers.onReview && (() => handlers.onReview!(entry.id)) });
    }
    case 'amount': return line('In Stock with no count yet.', { word: 'Count it.', href: stockHref });
    case 'cost': return context.stockCost == null
      ? line('In Stock with no cost yet.', { word: 'Add the cost.', href: stockHref })
      : line('In Stock with no bag weight yet.', { word: 'Add it.', href: stockHref });
    case 'writeup': return line('In Stock with no description.', { word: 'Write it up.', href: partHref('story') });
    case 'entry': return line('Written up, no About this tea yet.', { word: 'See it.', href: stockHref });
    case 'priced': return line('Written up, no price yet.', { word: 'Price it.', href: partHref('price') });
    case 'photo': return line('Priced, no photos yet.', { word: 'Add photos.', href: partHref('tea') });
    case 'public': return line('Ready, not on the shop yet.', { word: 'Publish it.', href: partHref('listed') });
    default: return line('');
  }
}

const linkClass = 'tap-target min-h-tap inline-flex items-center text-ui-13 text-tea-text underline underline-offset-4';

/** One tea in Waiting: its photo, its name, supplier, code and the one fact
 *  the step needs, and the one action. After a tap the row stays where it
 *  is and says the tea's new next step (`now`), so one tea can be carried
 *  from sample to Stock without hunting for it. */
export function WaitingRow({ entry, shown, now, context, handlers, fact, action: givenAction }: {
  entry: TeaCompassEntry;
  /** The group the row sits in. */
  shown: WaitingGroupId;
  /** The group the tea needs now; null when nothing more waits on it. */
  now: WaitingGroupId | null;
  context: WaitingRowContext;
  handlers: WaitingRowHandlers;
  /** Optional: the one fact, for a group that is not one of the path's steps. */
  fact?: string;
  /** Optional: the one action, for such a group. */
  action?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ text: string; retry: () => void } | null>(null);
  const [undo, setUndo] = useState<Partial<TeaCompassEntry> | null>(null);
  const redesign = useCurateRedesign();
  const [reasonOpen, setReasonOpen] = useState(false);
  const [lastWasReject, setLastWasReject] = useState(false);
  const name = entry.givenName?.trim() || entry.name?.trim() || 'Unnamed tea';
  const moved = now !== shown;
  const rejected = entry.decision === 'passed_on' || entry.status === 'pass';

  const save = (patch: Partial<TeaCompassEntry>, restore: Partial<TeaCompassEntry> | null, what: string) => {
    const run = async () => {
      setBusy(true); setFailure(null);
      try { await saveCompassEntry(entry.id, patch); setUndo(restore); setLastWasReject(patch.decision === 'passed_on'); }
      catch (error) { setFailure({ text: plainFailure(error, what), retry: () => void run() }); }
      finally { setBusy(false); }
    };
    void run();
  };

  const step = now ?? shown;
  const stockHref = context.stockProductId ? sharedStockRecordHref(context.stockProductId) : undefined;
  const partHref = (part: StockRecordPart) => context.stockProductId ? sharedStockRecordHref(context.stockProductId, part) : undefined;
  let action: ReactNode = null;
  if (givenAction !== undefined && !undo) action = givenAction;
  else if (undo) {
    action = <span className="flex flex-wrap items-center justify-end gap-2">
      {redesign?.pair && lastWasReject && <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => setReasonOpen(true)}>Add a reason</Button>}
      <Button variant="secondary" size="sm" type="button" className="tap-target" disabled={busy}
        onClick={() => save(undo, null, 'Undo')}>Undo</Button>
    </span>;
  } else if (!rejected && now && redesign?.pair && (step === 'taste' || step === 'decide')) {
    // The redesign: Reject and Want on a sample not yet tasted too, in the shared pair.
    const pair = <DecisionPair look={redesign.pairLook} value={null} quiet={false} disabled={busy} label={`Want or reject ${name}`} testId="waiting-row-pair"
      onChange={next => {
        if (next === 'reject') save({ decision: 'passed_on' }, { decision: entry.decision ?? 'considering', status: entry.status }, 'Reject');
        if (next === 'want') save({ decision: 'selected' }, { decision: entry.decision ?? 'considering' }, 'Want');
      }} />;
    action = <span className="flex flex-wrap items-center justify-end gap-2">
      {step === 'taste' && <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => handlers.onTaste(entry.id)}>Taste</Button>}
      {pair}
    </span>;
  } else if (!rejected && now) {
    if (step === 'arrival' && handlers.onReview) action = <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => handlers.onReview!(entry.id)}>Review</Button>;
    if (step === 'taste') action = <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => handlers.onTaste(entry.id)}>Taste</Button>;
    if (step === 'decide') action = <span className="flex flex-wrap items-center gap-2">
      <Button variant="quiet" size="sm" type="button" className="tap-target" disabled={busy}
        onClick={() => save({ decision: 'passed_on' }, { decision: entry.decision ?? 'considering', status: entry.status }, 'Reject')}>Reject</Button>
      <Button variant="secondary" size="sm" type="button" className="tap-target" disabled={busy}
        onClick={() => save({ decision: 'selected' }, { decision: entry.decision ?? 'considering' }, 'Want')}>Want</Button>
    </span>;
    if (step === 'stock') action = <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => handlers.onOpen(entry)}>Add to Stock</Button>;
    if (step === 'amount' && stockHref) action = <Link to={stockHref} className={linkClass}>Count</Link>;
    if (step === 'cost' && stockHref) action = <Link to={stockHref} className={linkClass}>Add cost</Link>;
    if (step === 'writeup' && context.stockProductId) action = <Link to={partHref('story')!} className={linkClass}>Write it up</Link>;
    if (step === 'entry' && stockHref) action = <Link to={stockHref} className={linkClass}>See</Link>;
    if (step === 'priced' && stockHref) action = <Link to={partHref('price')!} className={linkClass}>Price</Link>;
    if (step === 'photo' && stockHref) action = <Link to={partHref('tea')!} className={linkClass}>Photos</Link>;
    if (step === 'public' && stockHref) action = <Link to={partHref('listed')!} className={linkClass}>Publish</Link>;
  }

  // Each part is its own span, so a narrow row can shorten the supplier and keep the fact whole.
  const line2: ReactNode = moved
    ? rejected ? 'Rejected' : now ? `Next: ${GROUP_TITLES[now]}` : 'Nothing more waits on this tea'
    : [context.supplier, context.shortCode, fact ?? waitingFact(shown, entry, context)].filter(Boolean)
      .map((part, index) => <span key={index}>{index > 0 ? ' · ' : ''}{part}</span>);
  const photo = (entry.photos ?? []).find(Boolean);

  const reasonSheet = redesign?.pair && <RejectReasonSheet open={reasonOpen} onOpenChange={setReasonOpen} submitLabel="Save reason"
    onSubmit={reason => {
      setReasonOpen(false);
      if (!reason.trim()) return;
      const notes = useTeaCompassStore.getState().getEntry(entry.id)?.notes ?? entry.notes;
      void saveCompassEntry(entry.id, { notes: rejectReasonNotes(notes, reason) }).catch(error => setFailure({ text: plainFailure(error, 'Add a reason'), retry: () => setReasonOpen(true) }));
    }} />;

  return (
    <>
    {reasonSheet}
    <TeaCard teaType={entry.type} testId="library-waiting-row" className="library-waiting-row"
      title={<span className="flex min-w-0 flex-1 items-center gap-3">
        <CardImage src={photo} alt="" teaType={entry.type} className="library-waiting-photo shrink-0 rounded" onClick={() => handlers.onOpen(entry)} />
        <span className="min-w-0">
          <TeaCardTitle as="h3"><button type="button" className="tap-target text-left" onClick={() => handlers.onOpen(entry)}>{name}</button></TeaCardTitle>
          <span className="library-waiting-line block text-ui-12 text-tea-text-sec" role={failure ? 'alert' : undefined}>{failure ? failure.text : line2}</span>
        </span>
      </span>}
      actions={failure
        ? <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={failure.retry}>Try again</Button>
        : action} />
    </>
  );
}
