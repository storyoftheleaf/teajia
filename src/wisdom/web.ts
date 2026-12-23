/**
 * The Wisdom web, read: the ties around one tea, Wisdom page or country, named by
 * what they mean (Adrian, 2026-12-23, ideas 1 and 2 of the map). The web itself is
 * built and checked by scripts/wisdom-graph/build.mjs into generated/wisdomGraph.json;
 * this file only reads it. Teas are named from the public shop list, so a tea the
 * shop does not list never shows.
 */
import web from './generated/wisdomGraph.json';
import { wisdomPageHref } from './reference/pageHref';
import type { DraftReferencePage } from './reference/claims';

export type TieKind = 'sits-in' | 'holds' | 'kind-of' | 'kinds' | 'found-on' | 'found-here' | 'teas';

/** What each tie is called, and how its line is drawn on the map. */
export const TIE_KINDS: Record<TieKind, { label: string; line: 'solid' | 'double' | 'dotted' }> = {
  'sits-in': { label: 'Sits in', line: 'solid' },
  holds: { label: 'Within it', line: 'solid' },
  'kind-of': { label: 'Is a kind of', line: 'double' },
  kinds: { label: 'Its kinds', line: 'double' },
  'found-on': { label: 'Found on', line: 'dotted' },
  'found-here': { label: 'Found on it', line: 'dotted' },
  teas: { label: 'Teas', line: 'solid' },
};

export interface WebPage {
  id: string;
  label: string;
  kind: string;
  parent?: string;
  country?: string;
  kindOf?: string;
  open?: 'any' | 'own';
  foundOn?: string[];
}
export interface WebTea { id: string; pages: string[] }
export interface ShopTea { id: string; name: string; href: string }

export interface WebNode { id: string; label: string; href: string | null; kind: 'page' | 'tea' | 'country'; pageKind?: string }
export interface TieGroup { kind: TieKind; nodes: WebNode[] }

const DATA = web as unknown as { countries: Array<{ id: string; name: string }>; pages: WebPage[]; teas: WebTea[]; layout: Record<string, [number, number, number]> };
export const WEB_PAGES = new Map(DATA.pages.map(page => [page.id, page]));
export const WEB_COUNTRIES = new Map(DATA.countries.map(country => [country.id, country.name]));
export const WEB_TEAS = new Map(DATA.teas.map(tea => [tea.id, tea]));
export const WEB_LAYOUT = DATA.layout;

const PLACE_KINDS = new Set(['major_region', 'tea_area', 'mountain', 'village', 'locality']);
const TYPE_KINDS = new Set(['tea_type', 'tea_family']);
const shortLabel = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

export function mapHref(id: string): string {
  return `/wisdom/map?at=${encodeURIComponent(id)}`;
}

export function pageNode(id: string): WebNode | null {
  const page = WEB_PAGES.get(id);
  if (page) return { id: `page:${id}`, label: shortLabel(page.label), href: wisdomPageHref(id, page.kind as DraftReferencePage['kind']), kind: 'page', pageKind: page.kind };
  const country = WEB_COUNTRIES.get(id);
  return country ? { id: `country:${id}`, label: country, href: null, kind: 'country' } : null;
}

/** The chain above a page, nearest first: Mahei, then Greater Yiwu, Yunnan, China. */
export function chainAbove(pageId: string): WebNode[] {
  const chain: WebNode[] = [];
  const seen = new Set<string>();
  let page = WEB_PAGES.get(pageId);
  while (page && !seen.has(page.id)) {
    seen.add(page.id);
    const up = page.parent ?? page.country;
    if (!up) break;
    const node = page.parent ? pageNode(page.parent) : pageNode(page.country!);
    if (node) chain.push(node);
    page = page.parent ? WEB_PAGES.get(page.parent) : undefined;
  }
  return chain;
}

/** Every page under a page or country, at any depth (Yiwu holds Mahei). */
function below(id: string, isCountry = false): Set<string> {
  const out = new Set<string>();
  const walk = (parent: string, country: boolean) => {
    for (const page of DATA.pages) {
      const hit = country ? page.country === parent && !page.parent : page.parent === parent;
      if (hit && !out.has(page.id)) { out.add(page.id); walk(page.id, false); }
    }
  };
  walk(id, isCountry);
  return out;
}

const byLabel = (a: WebNode, b: WebNode) => a.label.localeCompare(b.label);
const nodes = (ids: Iterable<string>) => [...ids].map(pageNode).filter((node): node is WebNode => Boolean(node)).sort(byLabel);

/** The shop teas tied to a page or anything under it. */
export function teasUnder(id: string, shop: Map<string, ShopTea>, isCountry = false): WebNode[] {
  const reach = below(id, isCountry);
  if (!isCountry) reach.add(id);
  // A type also reaches the teas of the kinds that sit in it.
  for (const page of DATA.pages) if (page.kindOf === id) reach.add(page.id);
  return DATA.teas
    .filter(tea => shop.has(tea.id) && tea.pages.some(pageId => reach.has(pageId)))
    .map(tea => { const known = shop.get(tea.id)!; return { id: `tea:${tea.id}`, label: known.name, href: known.href, kind: 'tea' as const }; })
    .sort(byLabel);
}

/** The narrowest of a set of pages: drop any that is above another in the set. */
function narrowest(ids: string[]): string[] {
  const above = new Set(ids.flatMap(id => chainAbove(id).map(node => node.id.slice(node.id.indexOf(':') + 1))));
  return ids.filter(id => !above.has(id));
}

/** The named ties around one node, in reading order. Empty groups are left out. */
export function tiesOf(id: string, shop: Map<string, ShopTea>): TieGroup[] {
  const [prefix, key] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  const groups: TieGroup[] = [];
  const add = (kind: TieKind, list: WebNode[]) => { if (list.length) groups.push({ kind, nodes: list }); };
  if (prefix === 'tea') {
    const tea = WEB_TEAS.get(key);
    if (!tea || !shop.has(key)) return [];
    const pages = tea.pages.filter(pageId => WEB_PAGES.has(pageId));
    const kindOfPage = (pageId: string) => WEB_PAGES.get(pageId)!.kind;
    add('sits-in', nodes(narrowest(pages.filter(pageId => PLACE_KINDS.has(kindOfPage(pageId))))));
    add('kind-of', nodes(narrowest(pages.filter(pageId => TYPE_KINDS.has(kindOfPage(pageId)) || WEB_PAGES.get(pageId)!.kindOf))));
    add('found-here', nodes(pages.filter(pageId => WEB_PAGES.get(pageId)!.open)));
    return groups;
  }
  if (prefix === 'country') {
    add('holds', nodes(DATA.pages.filter(page => page.country === key && !page.parent).map(page => page.id)));
    add('teas', teasUnder(key, shop, true));
    return groups;
  }
  const page = WEB_PAGES.get(key);
  if (!page) return [];
  const chain = chainAbove(key);
  add('sits-in', chain.slice(0, 1));
  add('kind-of', nodes(page.kindOf ? [page.kindOf] : []));
  add('found-on', nodes(page.foundOn ?? []));
  add('holds', nodes(DATA.pages.filter(other => other.parent === key && !other.kindOf).map(other => other.id)));
  add('kinds', nodes(DATA.pages.filter(other => other.kindOf === key).map(other => other.id)));
  add('found-here', nodes(DATA.pages.filter(other => other.foundOn?.includes(key)).map(other => other.id)));
  add('teas', teasUnder(key, shop));
  return groups;
}

/** The label of any node id, for a breadcrumb or a title. */
export function labelOf(id: string, shop: Map<string, ShopTea>): string {
  const key = id.slice(id.indexOf(':') + 1);
  if (id.startsWith('tea:')) return shop.get(key)?.name ?? '';
  return pageNode(key)?.label ?? '';
}

/** What the map shows only Adrian: where the chain stops short (idea 4). */
export interface WebGap { node: WebNode; why: string }
export function webGaps(shop: Map<string, ShopTea>): { empty: WebGap[]; open: WebGap[]; shallow: WebGap[] } {
  const used = new Set(DATA.teas.filter(tea => shop.has(tea.id)).flatMap(tea => tea.pages));
  const empty = DATA.pages.filter(page => !used.has(page.id) && !teasUnder(page.id, shop).length)
    .map(page => ({ node: pageNode(page.id)!, why: 'No tea in the shop uses it yet' }));
  const open = DATA.pages.filter(page => page.open && !page.foundOn?.length)
    .map(page => ({ node: pageNode(page.id)!, why: 'Open to any tea, found on none yet' }));
  const shallow: WebGap[] = [];
  for (const tea of DATA.teas) {
    const known = shop.get(tea.id);
    if (!known) continue;
    const places = narrowest(tea.pages.filter(pageId => PLACE_KINDS.has(WEB_PAGES.get(pageId)?.kind ?? '')));
    const node = { id: `tea:${tea.id}`, label: known.name, href: known.href, kind: 'tea' as const };
    if (!places.length) shallow.push({ node, why: 'No place page yet' });
    else {
      const deeper = places.filter(pageId => DATA.pages.some(page => page.parent === pageId));
      if (deeper.length) shallow.push({ node, why: `Stops at ${pageNode(deeper[0])!.label}, which has places within it` });
    }
  }
  return { empty: empty.sort((a, b) => byLabel(a.node, b.node)), open, shallow: shallow.sort((a, b) => byLabel(a.node, b.node)) };
}
