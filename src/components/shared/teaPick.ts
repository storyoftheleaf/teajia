import Fuse from 'fuse.js';
import { TEA_TYPES } from '../../wisdom/vocabulary';

/** Who a tea came from. Given only to someone who may see it (worker/src/sourceLock.ts); left out for everyone else. */
export interface PickSource { key: string; title: string; code?: string; photo?: string }

/** One tea (or piece of teaware) as the picker reads it, whichever screen it comes from. */
export interface PickTea {
  id: string;
  name: string;
  /** The stored type ("Shou Puer", "Dark"); 'Teaware' for a piece. */
  type: string;
  unit: 'g' | 'pcs';
  /** What is left in stock; null when this person is not told. */
  left: number | null;
  year?: string | null;
  chineseName?: string | null;
  /** The product's own name where it differs from the given one; search reads it. */
  aka?: string | null;
  /** Where it grew, as the shop's row reads it: "Wuzhou, Guangxi, China". */
  origin?: string | null;
  /** The shop's own note, on a list wide enough for it. */
  about?: string | null;
  photo?: string | null;
  /** The dry leaf the shop lays under the row; only a photo known to be one. */
  leaf?: string | null;
  code?: string | null;
  source?: PickSource;
  /** The price a gram or a piece, as it is read: "$0.36/g". */
  rate?: string | null;
  /** A few words on the line: where it would come from, or that they have had it. */
  note?: string | null;
  /** Why this one cannot be chosen; it stays on the list, saying so. */
  closed?: string | null;
}
export interface PickGroup { key: string; title: string; ware: boolean; source?: PickSource; teas: PickTea[] }
export type PickBy = 'type' | 'seller';

export const NO_SELLER = 'none';
export const pickType = (type: string) => type.replace(/ Pu'?er$/i, '');

/** The order the shop lists its types in. */
const typeRank = (type: string) => { const at = (TEA_TYPES as readonly string[]).indexOf(type); return at < 0 ? TEA_TYPES.length : at; };
const codeNumber = (code?: string) => Number(code?.replace(/\D/g, '')) || Infinity;

/** The teas gathered by type (in the shop's order) or by who they came from (those with a face first, then by number). What is gone sits last. */
export function pickGroups(teas: PickTea[], by: PickBy): PickGroup[] {
  const groups = new Map<string, PickGroup>();
  for (const tea of teas) {
    const key = by === 'type' ? pickType(tea.type) : tea.source?.key ?? NO_SELLER;
    const group = groups.get(key) ?? {
      key, ware: true, teas: [], source: by === 'seller' ? tea.source : undefined,
      title: by === 'type' ? key : tea.source?.title ?? 'No seller',
    };
    group.ware &&= tea.unit === 'pcs';
    group.teas.push(tea);
    groups.set(key, group);
  }
  const gone = (tea: PickTea) => Number(tea.left !== null && tea.left <= 0);
  for (const group of groups.values()) {
    group.teas.sort((a, b) => gone(a) - gone(b) || typeRank(pickType(a.type)) - typeRank(pickType(b.type)) || a.name.localeCompare(b.name));
  }
  return [...groups.values()].sort((a, b) => by === 'type'
    ? typeRank(a.key) - typeRank(b.key) || a.key.localeCompare(b.key)
    : Number(!a.source) - Number(!b.source) || Number(!a.source?.photo) - Number(!b.source?.photo)
      || codeNumber(a.source?.code) - codeNumber(b.source?.code) || a.title.localeCompare(b.title));
}

const plain = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();
/** Every word typed has to be somewhere in the tea: its names, type, origin, year, code or who it came from. */
export function matchesPick(tea: PickTea, typed: string): boolean {
  const text = plain([tea.name, tea.aka, tea.chineseName, tea.origin, tea.type, tea.year, tea.code, tea.source?.title, tea.source?.code].filter(Boolean).join(' '));
  return plain(typed).split(/\s+/).filter(Boolean).every(word => text.includes(word));
}

/** The teas what was typed finds. Only when no tea holds it as typed, the nearest spelling. */
export function findTeas(teas: PickTea[], typed: string): PickTea[] {
  const exact = teas.filter(tea => matchesPick(tea, typed));
  if (exact.length || typed.trim().length < 4) return exact;
  return new Fuse(teas, { keys: ['name', 'aka', 'origin'], threshold: 0.3, ignoreLocation: true }).search(typed.trim()).map(found => found.item);
}

const RUNGS = [25, 50, 100, 250, 500, 1000];
/** The amounts − and + move through: 25, 50, 100, 250, 500, 1000 g and all that is left; each piece for teaware. */
export function pickSteps(tea: PickTea): number[] {
  const left = tea.left ?? Infinity;
  if (tea.unit === 'pcs') return Array.from({ length: Math.max(0, Math.min(left, 50)) }, (_, i) => i + 1);
  const rungs = RUNGS.filter(grams => grams < left);
  return Number.isFinite(left) && left > 0 ? [...rungs, left] : rungs;
}
/** Where a tea starts: 50 g, or all of it when there is less; one piece. */
export const startAmount = (tea: Pick<PickTea, 'unit' | 'left'>) => tea.unit === 'pcs' ? 1 : Math.min(50, tea.left ?? 50);

/** The amounts one tap away once the number is tapped, a whole cake or brick among them. */
export function quickAmounts(tea: PickTea, whole?: { grams: number; word: string }): { amount: number; label: string }[] {
  const left = tea.left ?? Infinity;
  if (tea.unit === 'pcs') return pickSteps(tea).slice(0, 5).map(amount => ({ amount, label: String(amount) }));
  const list = [50, 100, 250, 500].filter(grams => grams < left).map(amount => ({ amount, label: `${amount} g` }));
  if (whole && whole.grams < left) {
    const same = list.find(option => option.amount === whole.grams);
    if (same) same.label = `1 ${whole.word}`;
    else list.push({ amount: whole.grams, label: `1 ${whole.word}` });
  }
  if (Number.isFinite(left) && left > 0) list.push({ amount: left, label: `All ${left.toLocaleString('en-US')}` });
  return list.sort((a, b) => a.amount - b.amount);
}
