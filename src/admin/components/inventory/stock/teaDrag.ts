import type { DragEvent } from 'react';

// Drag a tea onto another supplier (Adrian, 2026-12-18: "drag and drop teas
// from one supplier to a different one if I'm organizing them"). A row starts
// the drag; a supplier's box in the list or its line in the rail takes it.

const TEA_DRAG = 'application/x-teajia-tea';
const OVER = 'tea-drop-over';

/** On a tea's row: carry its id. */
export function startTeaDrag(event: DragEvent, productId: string): void {
  event.dataTransfer.setData(TEA_DRAG, productId);
  event.dataTransfer.effectAllowed = 'move';
}

/** On a supplier's box or rail line: light up while a tea is over it, and hand
 *  the tea's id over when it is let go. */
export function teaDropTarget(onDrop: (productId: string) => void) {
  const carriesTea = (event: DragEvent) => event.dataTransfer.types.includes(TEA_DRAG);
  return {
    'data-tea-drop': '',
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!carriesTea(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      event.currentTarget.classList.add(OVER);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.classList.remove(OVER);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.currentTarget.classList.remove(OVER);
      const id = event.dataTransfer.getData(TEA_DRAG);
      if (!id) return;
      event.preventDefault();
      onDrop(id);
    },
  };
}

type Group = { key: string; label: string; items: readonly { id: string; vendorId?: string }[] };
type Tea = { id: string; vendor?: string | null; givenName?: string | null; productName: string };

/** A tea dropped on another supplier takes that supplier: its name on the shelf
 *  and its card, as the supplier sheet does. "Unknown" clears both. */
export async function moveTeaToSupplier(o: {
  productId: string; groupKey: string; groups: readonly Group[] | null | undefined; teas: readonly Tea[];
  save: (id: string, field: 'vendorId' | 'vendor', value: string | null) => Promise<void>;
  done: (message: string) => void;
}): Promise<void> {
  const group = o.groups?.find(candidate => candidate.key === o.groupKey);
  const tea = o.teas.find(candidate => candidate.id === o.productId);
  if (!group || !tea) return;
  const name = o.groupKey === 'Unknown' ? null : group.label;
  if ((tea.vendor || null) === name) return;
  await o.save(tea.id, 'vendorId', group.items.find(item => item.vendorId)?.vendorId ?? null);
  await o.save(tea.id, 'vendor', name);
  o.done(`${tea.givenName || tea.productName} is now with ${group.label}`);
}

// Drag a supplier's line in the side bar up or down, and it stays there
// (Adrian, 2026-12-20: "drag and drop the order of the different people ...
// so I can put my most relevant ones where they go"). The order is kept on
// this device; suppliers never placed follow, biggest shelf first.
const SELLER_DRAG = 'application/x-teajia-seller';
const SELLER_ORDER = 'teajia-stock-seller-order';
const SELLER_OVER = 'seller-drop-over';

export function savedSellerOrder(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SELLER_ORDER) ?? '[]');
    return Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : [];
  } catch { return []; }
}

/** Placed suppliers first, in the order they were put; the rest after, as `fallback` sorts them. */
export function inSellerOrder<T extends { key: string }>(groups: readonly T[], order: readonly string[], fallback: (a: T, b: T) => number): T[] {
  const at = (group: T) => { const index = order.indexOf(group.key); return index < 0 ? Number.POSITIVE_INFINITY : index; };
  return [...groups].sort((a, b) => (at(a) - at(b)) || (at(a) === Number.POSITIVE_INFINITY ? fallback(a, b) : 0));
}

/** Move `dragged` to just before `target` in what is shown, and keep the whole shown order. */
export function moveSeller(shown: readonly string[], dragged: string, target: string): string[] {
  if (dragged === target) return [...shown];
  const rest = shown.filter(key => key !== dragged);
  const index = rest.indexOf(target);
  const next = index < 0 ? [...rest, dragged] : [...rest.slice(0, index), dragged, ...rest.slice(index)];
  try { localStorage.setItem(SELLER_ORDER, JSON.stringify(next)); } catch { /* private mode: the order lasts this visit */ }
  return next;
}

/** On a supplier's rail line: it can be picked up, and another supplier dropped on it goes just above it. */
export function sellerDragProps(key: string, onPlace: (dragged: string, target: string) => void) {
  const carriesSeller = (event: DragEvent) => event.dataTransfer.types.includes(SELLER_DRAG);
  return {
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => { event.dataTransfer.setData(SELLER_DRAG, key); event.dataTransfer.effectAllowed = 'move'; },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!carriesSeller(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      event.currentTarget.classList.add(SELLER_OVER);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.classList.remove(SELLER_OVER);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.currentTarget.classList.remove(SELLER_OVER);
      const dragged = event.dataTransfer.getData(SELLER_DRAG);
      if (!dragged) return;
      event.preventDefault();
      onPlace(dragged, key);
    },
  };
}
