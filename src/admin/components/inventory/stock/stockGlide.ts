// The gentle change between Sheet and Cards (Adrian, 2026-12-22: "I find it a
// little intense when it jumps from one to another"): each tea on screen glides
// from its row to its card, or back, while the tabs and suppliers stay still.

const PARTS = ['photo', 'name'] as const;
type Boxes = Map<string, DOMRect>;

const pieces = () => [...document.querySelectorAll<HTMLElement>('[data-testid="inventory-scroll"] [data-product-id]')]
  .flatMap(tea => PARTS.map(part => ({ key: `${tea.dataset.productId}:${part}`, el: tea.querySelector<HTMLElement>(`[data-glide="${part}"]`) })))
  .filter((piece): piece is { key: string; el: HTMLElement } => !!piece.el);

const onScreen = (box: DOMRect) => box.bottom > -200 && box.top < window.innerHeight + 200;

/** Where every tea on screen is now, or null when nothing should move. */
export function measureTeas(): Boxes | null {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  return new Map(pieces().map(({ key, el }) => [key, el.getBoundingClientRect()] as const).filter(([, box]) => onScreen(box)));
}

/** Moves each tea from where it was to where it now stands. */
export function glideTeas(before: Boxes): void {
  // Read every place first, then move, so the page is laid out once.
  const moves = pieces().map(({ key, el }) => ({ key, el, from: before.get(key), to: el.getBoundingClientRect() }));
  for (const { key, el, from, to } of moves) {
    if (typeof el.animate !== 'function' || !onScreen(to)) continue;
    const timing = { duration: 420, easing: 'cubic-bezier(.22,.8,.24,1)' };
    if (!from || !to.width || !from.width) { el.animate([{ opacity: 0 }, { opacity: 1 }], timing); continue; }
    const scale = key.endsWith(':photo') ? ` scale(${from.width / to.width})` : '';
    el.animate([{ transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)${scale}` }, { transformOrigin: '0 0', transform: 'none' }], timing);
  }
}
