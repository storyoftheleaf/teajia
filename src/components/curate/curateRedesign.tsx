import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { GRAM_PRESETS, type TeaForm } from '../TeaCompass/types';

/**
 * The Curate redesign (todo/ux-upgrade/curate-redesign.md), as one switch per
 * question it puts to Adrian. Off (no provider) is today's Curate, exactly.
 * The UX preview's "New" version turns the recommended answers on; changing
 * one answer here changes it everywhere that part is drawn, so a different
 * pick is a one-line swap.
 */
export interface CurateRedesign {
  /** Q1: one Reject and Want pair on every tea row; no answer yet is what Considering was. */
  pair: boolean;
  /** Which of the three looks for the pair (the preview's pair-look pictures). */
  pairLook: 1 | 2 | 3;
  /** Q2: Reject acts at once; "Undo" and "Add a reason" show on the row after. */
  rejectAtOnce: boolean;
  /** Q3: "Sort your tasting" folds into Waiting's "Tasted, want it?". */
  sortIntoWaiting: boolean;
  /** Q4: Tea details is one page laid out like Source, with a jump row. */
  onePagePanel: boolean;
  /** Q5: the "Queue" star is removed. */
  dropQueue: boolean;
  /** Q6: the ruler folds into the slider, whose marks are the weights you tap. */
  weightsOnSlider: boolean;
  /** Q7: Orders holds supplier orders only (no Quick sale, no Sales filter). */
  ordersOnly: boolean;
  /** Q8: the four second copies of the same button are removed. */
  oneDoor: boolean;
  /**
   * Optional: which of the three looks the redesign is drawn in (the preview's
   * `?dir=`). A is today's layout, polished; B is flat rows, like the shop; C
   * keeps every answer under the thumb. Left out is the redesign as first built.
   * The look itself is in src/styles/curate-directions.css, keyed on
   * `html[data-curate-dir]`; C also docks the answer row (see `docksAnswers`).
   */
  direction?: CurateDirection;
  /**
   * Optional: how look B draws Waiting (the preview's `?wait=`). Left out is 4,
   * the Library guided: every tea is its own Library card with one guide line
   * on top naming its next step. 1 to 3 are the word-only drafts (a quiet
   * checklist, what is next, by where you are) and 0 is the first board.
   */
  waiting?: WaitingDraft;
  /**
   * Optional: which refined draft of look B's tea card is drawn (the preview's
   * `?card=`), in the Library, Waiting and Source. 1 is today's tinted card made
   * sleeker, 2 a ledger with the type as a thin stripe, 3 two columns with the
   * figures at the right, 4 is 1 with 2's line of figures. Left out is 4, and
   * 0 is B as it was. The look is styles (`html[data-curate-card]` in
   * curate-directions.css); 4 also words the figures plainly (`plainFigures`).
   */
  card?: CardDraft;
}

export type CardDraft = 0 | 1 | 2 | 3 | 4;

/** Which draft of the tea card look B draws: 4 unless another is asked for. Null for B as it was and outside B. */
export function cardDraft(redesign: CurateRedesign | null): Exclude<CardDraft, 0> | null {
  if (redesign?.direction !== 'B') return null;
  return redesign.card === 0 ? null : redesign.card ?? 4;
}

/** Card 4 words its figures plainly (Adrian, 2026-11-29: "What is quote for?"): the supplier's price, and the weight as its grams. */
export function plainFigures(redesign: CurateRedesign | null): boolean {
  return cardDraft(redesign) === 4;
}

export type WaitingDraft = 0 | 1 | 2 | 3 | 4;

export type CurateDirection = 'A' | 'B' | 'C';

/** Direction C keeps the pair and Save in a bar at the bottom of the panel. */
export function docksAnswers(redesign: CurateRedesign | null): boolean {
  return redesign?.direction === 'C';
}

/** The first draft of look B's Waiting, a to-do board (`?wait=0`): a jump row
 *  of its groups, and a long group folded after its first few rows. */
export function waitingIsBoard(redesign: CurateRedesign | null): boolean {
  return redesign?.direction === 'B' && redesign.waiting === 0;
}

/** How look B draws Waiting: 4, the Library guided, unless a draft is asked for. Null for the board and outside B. */
export function waitingDraft(redesign: CurateRedesign | null): Exclude<WaitingDraft, 0> | null {
  if (redesign?.direction !== 'B') return null;
  return redesign.waiting === 0 ? null : redesign.waiting ?? 4;
}

/** Waiting is the Library, guided (Adrian, 2026-11-29: "Why is it not a card
 *  like the other library stuff?"): each tea is its Library card under the
 *  step it waits for. */
export function waitingIsCards(redesign: CurateRedesign | null): boolean {
  return waitingDraft(redesign) === 4;
}

/** The recommended answer to every question. */
export const NEW_CURATE: CurateRedesign = {
  pair: true, pairLook: 1, rejectAtOnce: true, sortIntoWaiting: true, onePagePanel: true,
  dropQueue: true, weightsOnSlider: true, ordersOnly: true, oneDoor: true,
};

/**
 * The weights the slider's marks carry (Q6): exactly the ones the ruler's
 * "Quoted weight" sheet offered for the tea's form, so none is further away.
 * Any other weight is typed in Grams, as "Other weight" was.
 */
export function quoteWeightsFor(form: TeaForm | undefined): readonly number[] {
  return GRAM_PRESETS[form || 'Loose'] ?? GRAM_PRESETS.Loose;
}

const CurateRedesignContext = createContext<CurateRedesign | null>(null);

export function CurateRedesignProvider({ value, children }: { value: CurateRedesign; children: ReactNode }) {
  // The direction is named on the page itself, so sheets and the tasting, which
  // are drawn outside this part of the page, wear the same look.
  const direction = value.direction;
  const waiting = waitingDraft(value);
  const card = cardDraft(value);
  useEffect(() => {
    if (!direction) return;
    const page = document.documentElement.dataset;
    page.curateDir = direction;
    if (waiting) page.curateWait = String(waiting);
    if (card) page.curateCard = String(card);
    return () => { delete page.curateDir; delete page.curateWait; delete page.curateCard; };
  }, [direction, waiting, card]);
  return <CurateRedesignContext.Provider value={value}>{children}</CurateRedesignContext.Provider>;
}

/** The redesign's answers, or null for today's Curate. */
export function useCurateRedesign(): CurateRedesign | null {
  return useContext(CurateRedesignContext);
}
