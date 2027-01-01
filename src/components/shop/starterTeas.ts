import type { InventoryItem } from '../../types';

/**
 * The three teas the shop offers a newcomer, with the plain words that say what
 * each one is like (Adrian, 2026-12-30: "a rich chocolatey pu'er, a gentler
 * white tea and then the strong Dancong"; the pu'er approved 2026-12-31).
 * Named by product id. A tea that leaves the shop or cannot be bought drops
 * out, and with fewer than two left the line is not drawn at all.
 */
export const STARTER_TEAS: ReadonlyArray<{ id: string; kind: string }> = [
  { id: '11a44249-4f24-450c-919f-ca5730788630', kind: 'a gentler white' },
  { id: '2e8d5029-03f7-4410-8481-8f2bb256ab86', kind: 'a strong Dancong' },
  { id: '6876236c-bcc5-49d8-b918-5c5db02ca2a5', kind: 'a rich, chocolatey pu’er' },
];

export function starterTeasFrom<T extends Pick<InventoryItem, 'id'>>(inventory: readonly T[]): Array<{ item: T; kind: string }> {
  const byId = new Map(inventory.map(item => [item.id, item]));
  const found = STARTER_TEAS.flatMap(({ id, kind }) => {
    const item = byId.get(id);
    return item ? [{ item, kind }] : [];
  });
  return found.length >= 2 ? found : [];
}
