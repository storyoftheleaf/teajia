import type { InventoryItem } from '../../types';
import { normalizeTeaType } from '../../wisdom/vocabulary';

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

/**
 * In a seller's store nobody has picked three, so the same three doors open on
 * what they have: a light tea, an oolong, a dark one, each the least to try.
 */
const DOORS: ReadonlyArray<ReadonlyArray<{ type: string; kind: string }>> = [
  [{ type: 'White', kind: 'a gentler white' }, { type: 'Green', kind: 'a fresh green' }, { type: 'Yellow', kind: 'a soft yellow' }, { type: 'Red', kind: 'a warm red' }],
  [{ type: 'Oolong', kind: 'a fragrant oolong' }, { type: 'Sheng', kind: 'a lively raw pu\u2019er' }],
  [{ type: 'Shou', kind: 'a rich, dark pu\u2019er' }, { type: 'Dark', kind: 'a smooth dark tea' }],
];

type Starter = Pick<InventoryItem, 'id'> & Partial<Pick<InventoryItem, 'seller' | 'packs' | 'type' | 'image'>>;
const leastToTry = (item: Starter) => Math.min(...(item.packs ?? []).filter(pack => pack.available).map(pack => pack.usd));

export function starterTeasFrom<T extends Starter>(inventory: readonly T[]): Array<{ item: T; kind: string }> {
  const byId = new Map(inventory.map(item => [item.id, item]));
  const found = inventory.some(item => item.seller)
    ? DOORS.flatMap(door => {
      for (const { type, kind } of door) {
        const teas = inventory.filter(item => (normalizeTeaType(item.type ?? '') ?? item.type) === type && item.image && Number.isFinite(leastToTry(item)));
        if (teas.length) return [{ item: teas.reduce((least, item) => leastToTry(item) < leastToTry(least) ? item : least), kind }];
      }
      return [];
    })
    : STARTER_TEAS.flatMap(({ id, kind }) => {
      const item = byId.get(id);
      return item ? [{ item, kind }] : [];
    });
  return found.length >= 2 ? found : [];
}
