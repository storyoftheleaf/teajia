// The small rules of the pour page (PourView.tsx), kept apart so they can be
// checked without a browser.

import { NO_SUPPLIER, supplierLabel } from '../components/inventory/phone/groupStock';
import { normalizeTeaType, TEA_TYPES, type TeaType } from '../../wisdom/vocabulary';
import { typeLeafPhoto } from '../../lib/photoPlaces';

export type PourTea = {
  id: string; name: string; product_name: string | null; chinese_name: string | null; type: string | null; classification: string | null;
  year: number | null; image_url: string | null; stock_grams: number | null; status: string | null;
  created_at: string | null; sample: number; can_deduct?: boolean;
  /** What a gram sells for on the shelf, in US dollars; null where it is not known. */
  price_per_gram?: number | null;
  /** At a host's own table: the shop's shelf or the host's own chest. */
  shelf?: 'shop' | 'chest';
  /** Who supplied it, on the shop's own pour page only. */
  vendor?: string | null;
};
export type PouredTea = {
  id: string; pour_id?: string | null; product_id: string | null; name: string; grams: number | null; short: boolean; can_take_back: boolean;
  image_url: string | null; stock_grams: number | null;
};
export type PourSit = {
  id: string; title: string; date: string; timezone: string | null; casual: boolean; happened: boolean;
  link: string | null; note: string | null; place: { id: string; name: string | null } | null;
  has_way: boolean; way_open: boolean; teas: PouredTea[];
};

/** The day on this phone's own calendar, as the sit keeps it. */
export function localDay(now: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/**
 * One key on the number pad. Digits and one decimal point, one place after
 * it, four digits before it; a leading point reads "0.".
 */
export function addKey(typed: string, key: string): string {
  if (key === 'back') return typed.slice(0, -1);
  if (key === '.') return typed.includes('.') ? typed : `${typed || '0'}.`;
  if (!/^\d$/.test(key)) return typed;
  const [whole, part] = typed.split('.');
  if (part !== undefined) return part.length >= 1 ? typed : typed + key;
  if (whole === '0') return key;
  return whole.length >= 4 ? typed : typed + key;
}

/** The weight typed, or null while there is none to enter. */
export function gramsOf(typed: string): number | null {
  const value = Number(typed);
  return typed !== '' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * A kind the Wisdom Base names inside a family (Liu Bao, Lapsang Souchong,
 * yancha), found on the shelf by the words in a tea's own names.
 */
export type NamedKind = { label: string; needles: string[] };

const fold = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’'\-]/g, '').replace(/\s+/g, ' ').trim();

/** The named kinds, from the Wisdom Base's own pages of kind `tea_type`. */
export function namedKindsFrom(pages: readonly { kind: string; label: string; nativeName?: string }[]): NamedKind[] {
  return pages.filter(page => page.kind === 'tea_type').map(page => {
    const split = /^(.*?)\s*\((.*)\)\s*$/.exec(page.label);
    const names = split ? [split[1], split[2]] : [page.label];
    return { label: names[0], needles: [...names.map(fold), page.nativeName ?? ''].filter(Boolean) };
  });
}

const namesOf = (tea: PourTea) => fold([tea.name, tea.product_name, tea.chinese_name, tea.classification].filter(Boolean).join(' '));

/** How the shelf opens: by the shop's tea types, or by who supplied the tea. */
export type PourGrouping = 'type' | 'supplier';
export const NO_TYPE = 'No type';

/** A tea's type in the shop's own words (Sheng Puer is Sheng), or No type. */
export function typeOf(tea: PourTea): string {
  return normalizeTeaType(tea.type) ?? NO_TYPE;
}

const supplierOf = (tea: PourTea) => supplierLabel(tea.vendor);

/** The dry-leaf picture behind a type's tile (public/photos/pour-leaves, porcelain grade); none for No type. */
export function leafPhotoOf(kind: string): string | null {
  return (TEA_TYPES as readonly string[]).includes(kind) ? typeLeafPhoto(kind) : null;
}

/** The group a tea sits in under one grouping. */
export function groupOf(tea: PourTea, by: PourGrouping): string {
  return by === 'supplier' ? supplierOf(tea) : typeOf(tea);
}

/**
 * The first screen's tiles: the shop's types in the shop's order (never a
 * kind the Wisdom Base names, which sits inside its type), or the suppliers
 * with the most teas first. The tea with no type or supplier comes last.
 */
export function groupCounts(teas: PourTea[], by: PourGrouping = 'type'): { kind: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const tea of teas) counts.set(groupOf(tea, by), (counts.get(groupOf(tea, by)) ?? 0) + 1);
  const none = by === 'supplier' ? NO_SUPPLIER : NO_TYPE;
  const named = [...counts].filter(([kind]) => kind !== none);
  const ordered = by === 'type'
    ? named.sort((a, b) => TEA_TYPES.indexOf(a[0] as TeaType) - TEA_TYPES.indexOf(b[0] as TeaType))
    : named.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return [...ordered, ...(counts.has(none) ? [[none, counts.get(none)!] as [string, number]] : [])].map(([kind, count]) => ({ kind, count }));
}

/** The named kinds a tea's own names carry (Liu Bao, Yancha), never one that only repeats its type (Shou). */
function namedOf(tea: PourTea, named: readonly NamedKind[]): string[] {
  const names = namesOf(tea);
  const type = fold(typeOf(tea));
  return named.filter(kind => kind.needles.some(needle => names.includes(needle)))
    .map(kind => kind.label).filter(label => !fold(label).includes(type) && !type.includes(fold(label)));
}

/** Inside one group: the named kinds its teas carry, as smaller choices, the most teas first. */
export function namedWithin(teas: PourTea[], named: readonly NamedKind[]): { kind: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const tea of teas) for (const kind of namedOf(tea, named)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([kind, count]) => ({ kind, count }));
}

/** What the shelf shows: one group (and one named kind inside it) and every typed word. */
export type PourFilter = { by?: PourGrouping; group?: string; within?: string };

export function matchesTea(tea: PourTea, filter: PourFilter, query: string, named: readonly NamedKind[] = []): boolean {
  if (filter.group && groupOf(tea, filter.by ?? 'type') !== filter.group) return false;
  if (filter.within && !namedOf(tea, named).includes(filter.within)) return false;
  const words = fold(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const text = fold([tea.name, tea.product_name, tea.chinese_name, tea.type, tea.classification, tea.year].filter(Boolean).join(' '));
  return words.every(word => text.includes(word));
}

/** Lowest price of a gram first; a tea with no price goes last, then by name. */
export function byPrice(teas: PourTea[]): PourTea[] {
  const price = (tea: PourTea) => (typeof tea.price_per_gram === 'number' ? tea.price_per_gram : Infinity);
  return [...teas].sort((a, b) => price(a) - price(b) || a.name.localeCompare(b.name));
}

/** The price of a gram as the page prints it: a dash where it is not known. */
export function pricePerGram(tea: PourTea): string {
  return typeof tea.price_per_gram === 'number' ? '$' + tea.price_per_gram.toFixed(2) + '/g' : '–';
}

/** The sit a pour on this day joins: the one made here for that day, else a session of that day. */
export function sitForDay(sits: PourSit[], day: string): PourSit | null {
  const onDay = sits.filter(sit => sit.date.slice(0, 10) === day);
  return onDay.find(sit => sit.casual) ?? onDay[0] ?? null;
}
