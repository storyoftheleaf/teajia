// PREVIEW ONLY, not for merge as is. Three ways to make "Work with Teajia"
// easy to find (Adrian, 2026-12-07: "It's hard to find... it feels like it's
// buried"), shown on the real pages behind `?wwt=1|2|3`. Without the word in
// the address every page renders exactly as before. The choice is kept for the
// tab, so a tap from Home to Tea spaces to the offer stays in the same option;
// `?wwt=0` clears it. When Adrian picks one, its branch becomes the page and
// this file is deleted.
//
// 1  Every door to one page: Home's plate and a band at the top of Tea spaces
//    go straight to /advise; the work at Intaaya sits above the spaces made.
// 2  Tea spaces in two halves: the front page opens on a choice, Visit or Work
//    with Teajia, so the bar word leads to the offer in one more tap.
// 3  A home presence: Home's plate is the offer, with Intaaya's photograph;
//    /advise opens on the work before the steps.
import { useLocation } from 'react-router-dom';

export type WwtOption = 0 | 1 | 2 | 3;

const KEY = 'tj-wwt-preview';

/** The name every door to the offer carries in the preview. A placeholder until Adrian names it. */
export const WWT_NAME = 'Work with Teajia';

function parse(value: string | null): WwtOption | null {
  return value === '0' || value === '1' || value === '2' || value === '3' ? (Number(value) as WwtOption) : null;
}

/** Which option this tab is previewing; 0 is the site as it is. */
export function useWwtOption(): WwtOption {
  const { search } = useLocation();
  const asked = parse(new URLSearchParams(search).get('wwt'));
  try {
    if (asked !== null) {
      window.sessionStorage.setItem(KEY, String(asked));
      return asked;
    }
    return parse(window.sessionStorage.getItem(KEY)) ?? 0;
  } catch {
    return asked ?? 0;
  }
}
