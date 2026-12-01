import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { GRAM_PRESETS, type TeaForm } from '../TeaCompass/types';
import '../../styles/curate-directions.css';

/**
 * The Curate redesign (todo/ux-upgrade/curate-redesign.md), as one switch per
 * question it put to Adrian. Off (no provider) is Curate as it was before.
 * /admin/compass turns Adrian's answers on (NEW_CURATE): the look he picked
 * (flat rows like the shop, the tinted card with its line of figures) and
 * Waiting as the Library, guided, where each tea is its Library card with one
 * guide line naming its next step and a chosen tea goes by way of its
 * supplier's next order. Changing one answer here changes it everywhere that
 * part is drawn.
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
}

/** Adrian's answer to every question (2026-11-29). */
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
  // The look is named on the page itself, so sheets and the tasting, which are
  // drawn outside this part of the page, wear it too. The styles in
  // src/styles/curate-directions.css read these three: B is the look, the
  // first 4 Waiting as the Library guided, the second 4 the tea card.
  useLayoutEffect(() => {
    const page = document.documentElement.dataset;
    page.curateDir = 'B';
    page.curateWait = '4';
    page.curateCard = '4';
    return () => { delete page.curateDir; delete page.curateWait; delete page.curateCard; };
  }, []);
  return <CurateRedesignContext.Provider value={value}>{children}</CurateRedesignContext.Provider>;
}

/** The redesign's answers, or null for today's Curate. */
export function useCurateRedesign(): CurateRedesign | null {
  return useContext(CurateRedesignContext);
}
