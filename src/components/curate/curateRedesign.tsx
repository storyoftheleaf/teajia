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
   * Optional: which of the three calm drafts of Waiting look B is drawn in
   * (the preview's `?wait=`). 1 is a quiet checklist, 2 opens on what is next
   * with the rest folded to their headings, 3 splits it by where you are.
   * Left out is the board.
   */
  waiting?: WaitingDraft;
}

export type WaitingDraft = 1 | 2 | 3;

export type CurateDirection = 'A' | 'B' | 'C';

/** Direction C keeps the pair and Save in a bar at the bottom of the panel. */
export function docksAnswers(redesign: CurateRedesign | null): boolean {
  return redesign?.direction === 'C';
}

/** Direction B draws Waiting as a to-do board: a jump row of its groups, and
 *  a long group folded after its first few rows. */
export function waitingIsBoard(redesign: CurateRedesign | null): boolean {
  return redesign?.direction === 'B' && !redesign.waiting;
}

/** The calm draft of Waiting being tried in look B, if any. */
export function waitingDraft(redesign: CurateRedesign | null): WaitingDraft | null {
  return redesign?.direction === 'B' ? redesign.waiting ?? null : null;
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
  useEffect(() => {
    if (!direction) return;
    document.documentElement.dataset.curateDir = direction;
    if (waiting) document.documentElement.dataset.curateWait = String(waiting);
    return () => { delete document.documentElement.dataset.curateDir; delete document.documentElement.dataset.curateWait; };
  }, [direction, waiting]);
  return <CurateRedesignContext.Provider value={value}>{children}</CurateRedesignContext.Provider>;
}

/** The redesign's answers, or null for today's Curate. */
export function useCurateRedesign(): CurateRedesign | null {
  return useContext(CurateRedesignContext);
}
