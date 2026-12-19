import { useEffect, useState } from 'react';
import type React from 'react';

// iOS Safari does not shrink the page when the keyboard opens: it slides the
// keyboard OVER it, so anything fixed to the bottom (the phone Stock sheet,
// where the count is typed) sits underneath the keys and cannot be reached.
// The visual viewport is the one thing that does know how much the keyboard
// covers, so a bottom sheet reads it and lifts itself by exactly that.

/** Below this, the difference is Safari's own toolbar settling, not a keyboard. */
const KEYBOARD_MIN_PX = 80;

/** Pixels of the layout viewport the on-screen keyboard is covering, or 0. */
export function keyboardCover(
  innerHeight: number,
  viewport: { height: number; offsetTop: number; scale: number } | null | undefined,
): number {
  if (!viewport) return 0;
  // Pinching to zoom also shrinks the visual viewport; that is not a keyboard.
  if (viewport.scale > 1.01) return 0;
  const covered = innerHeight - viewport.height - viewport.offsetTop;
  return covered > KEYBOARD_MIN_PX ? Math.round(covered) : 0;
}

export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const read = () => setInset(keyboardCover(window.innerHeight, vv));
    read();
    vv.addEventListener('resize', read);
    vv.addEventListener('scroll', read);
    return () => {
      vv.removeEventListener('resize', read);
      vv.removeEventListener('scroll', read);
    };
  }, []);
  return inset;
}

/**
 * Style for a `.sheet-behind-nav` sheet: with the keyboard up it sits on top of
 * the keys, and drops the bottom bar's clearance, since the keyboard is covering
 * the bar too.
 */
export function useSheetAboveKeyboard(): React.CSSProperties | undefined {
  const inset = useKeyboardInset();
  return inset > 0 ? { bottom: inset, paddingBottom: 8 } : undefined;
}

/** More than this and something other than Safari's toolbar is covering the foot. */
const TOOLBAR_MAX_PX = 160;

/** How long after focus leaves a field the keyboard is given to finish leaving. */
const KEYBOARD_SETTLE_MS = 450;

function isTyping(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color', 'image'].includes(el.type);
  }
  return false;
}

/**
 * Pixels of the screen's foot that Safari is covering while nobody is typing,
 * or 0. iOS Safari (26 especially) sometimes leaves a fixed element where the
 * page's foot was before its toolbar slid back up, or after the keyboard went
 * away, so a bar fixed to the bottom ends up under the toolbar. The visual
 * viewport still knows where the visible foot is; the gap is how far to lift.
 */
export function toolbarCover(
  innerHeight: number,
  viewport: { height: number; offsetTop: number; scale: number } | null | undefined,
  typing: boolean,
): number {
  if (!viewport || typing) return 0;
  if (viewport.scale > 1.01) return 0;
  const covered = Math.round(innerHeight - viewport.height - viewport.offsetTop);
  if (covered < 2) return 0;
  // Taller than any toolbar: a keyboard still sliding away, not Safari's chrome.
  if (covered > TOOLBAR_MAX_PX) return 0;
  return covered;
}

/**
 * True while iOS is rubber-banding the page past its top or end. The bounce
 * moves the visual viewport, which would read as a toolbar and lift the bars;
 * the bars hold still until the page settles.
 */
export function isOverscrolled(
  scrollY: number,
  innerHeight: number,
  scrollHeight: number,
  viewportOffsetTop: number,
): boolean {
  if (scrollY < 0 || viewportOffsetTop < 0) return true;
  return scrollY > Math.max(0, scrollHeight - innerHeight) + 1;
}

/**
 * Keeps the phone's bottom bars (navigation, upper storey, edge fade) on the
 * visible foot of the screen: writes `--vv-lift` on <html>, which
 * `--bottom-nav-floor` in tokens.css adds to the bars' resting place.
 */
export function useBottomBarLift(): void {
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const root = document.documentElement;
    let frame = 0;
    let last = -1;
    let settleTimer = 0;
    const read = () => {
      frame = 0;
      if (isOverscrolled(window.scrollY, window.innerHeight, document.documentElement.scrollHeight, vv.offsetTop)) return;
      const lift = toolbarCover(window.innerHeight, vv, settleTimer !== 0 || isTyping(document.activeElement));
      if (lift === last) return;
      last = lift;
      if (lift) root.style.setProperty('--vv-lift', `${lift}px`);
      else root.style.removeProperty('--vv-lift');
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(read); };
    read();
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('pageshow', schedule);
    window.addEventListener('orientationchange', schedule);
    document.addEventListener('focusin', schedule);
    // The keyboard takes a moment to slide away after focus leaves; reading
    // the shrinking viewport meanwhile would lift the bars and drop them again.
    const settle = () => {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => { settleTimer = 0; schedule(); }, KEYBOARD_SETTLE_MS);
    };
    document.addEventListener('focusout', settle);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (settleTimer) clearTimeout(settleTimer);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('pageshow', schedule);
      window.removeEventListener('orientationchange', schedule);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', settle);
      root.style.removeProperty('--vv-lift');
    };
  }, []);
}
