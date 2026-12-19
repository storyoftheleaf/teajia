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
  /** Q4: Tea details is one page laid out like Source, with a jump row. Q5 rides on it: the page has no "Queue" star. */
  onePagePanel: boolean;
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
  weightsOnSlider: true, ordersOnly: true, oneDoor: true,
};

/**
 * The standard weights a supplier quotes, one list per form (Adrian,
 * 2026-12-02: "marks at standard measurement values... per kilo, 600 gram,
 * 500 grams. Cakes have different markings. 150, 75"). Loose leaf is sold by
 * the 50 g to the kilo and the jin (600 g in Taiwan, 500 g in China); cakes
 * come in their pressed sizes, 357 g the usual one.
 */
const STANDARD_WEIGHTS: Record<TeaForm, readonly number[]> = {
  Loose: [50, 100, 150, 250, 500, 600, 1000],
  Rolled: [50, 100, 150, 250, 500, 600, 1000],
  Cake: [75, 100, 150, 200, 250, 357, 400],
  Brick: [100, 250, 500, 1000],
  Tuo: [100, 250, 500],
  Ball: [50, 100, 250],
  Bag: [50, 100, 150, 250, 500],
};

/**
 * The weights the slider's marks carry (Q6), every one a tap, and the chips
 * on a wanted tea's next order. Any other weight is typed in Grams.
 */
export function quoteWeightsFor(form: TeaForm | undefined): readonly number[] {
  return STANDARD_WEIGHTS[form || 'Loose'] ?? GRAM_PRESETS.Loose;
}

/** A weight as a mark reads it: 1000 is "1 kg". */
export function weightWord(grams: number): string {
  return grams >= 1000 && grams % 1000 === 0 ? `${grams / 1000} kg` : String(grams);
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
