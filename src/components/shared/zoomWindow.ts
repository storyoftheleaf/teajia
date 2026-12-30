/**
 * What every "go into it" view shares, whatever it draws (`NamesZoom`, the land map): when it counts as
 * a phone, how it lies over the whole window, a Mac trackpad's pinch, and the keys while it is open.
 */
import type React from 'react';

export const SMALL = '(max-width: 819px), (max-height: 31em)';
/** Type steps tried, largest first, until a page fits the window whole. */
export const FIT_SCALES = [1, 0.94, 0.88, 0.82, 0.76, 0.7];

/** The browser's top layer, so no parent can clip it. */
export function openOnTop(element: HTMLElement) {
  if (typeof element.showPopover === 'function') { element.setAttribute('popover', 'manual'); element.showPopover(); }
}
export function closeOnTop(element: HTMLElement) {
  if (element.hasAttribute('popover')) { element.hidePopover(); element.removeAttribute('popover'); }
}

/** Safari on a Mac reports a trackpad pinch only this way. `run` gets the pinch's scale now and at the event before. */
export function onTrackpadPinch(element: HTMLElement, signal: AbortSignal, run: (scale: number, before: number, clientX: number, clientY: number) => void) {
  let before = 1;
  for (const type of ['gesturestart', 'gesturechange']) element.addEventListener(type, event => {
    const { scale, clientX, clientY } = event as Event & { scale: number; clientX: number; clientY: number };
    if (navigator.maxTouchPoints > 1) return;
    event.preventDefault();
    if (type === 'gesturestart') { before = 1; return; }
    run(scale, before, clientX, clientY); before = scale;
  }, { signal, passive: false });
}

/** Keys while it is open: Escape comes back, Tab goes round what is open, and the page underneath stays where it was left. */
export function keepKeys(event: React.KeyboardEvent, back: () => void, ownScroll = 'button, a') {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); }
  // Never to the page hidden behind it.
  if (event.key === 'Tab') {
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]')].filter(one => one.getClientRects().length && getComputedStyle(one).visibility === 'visible');
    const at = stops.indexOf(document.activeElement as HTMLElement), next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
    event.preventDefault(); stops[next]?.focus();
  }
  if ([' ', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(event.key) && !(event.target as HTMLElement).closest(ownScroll)) event.preventDefault();
}
