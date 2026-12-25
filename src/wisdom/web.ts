/**
 * The Wisdom web as one set of named ties (Adrian, 2026-12-23: "every single tea that
 * uses that term is interconnected... so we can see and visualize this web"). Built
 * from the checked web (generated/wisdomGraph.json, scripts/wisdom-graph/build.mjs)
 * and the public shop's teas, so a tea the shop does not list never shows.
 *
 * Nodes: Wisdom pages by id, countries `c:<id>`, shop teas `t:<product id>` and notes
 * from the cup `n:<word>` (a word two or more teas share). Ties, each named:
 * sits (a place in the one above, a tea in its place), kind (a type in its family, a
 * grade or tea in its type), found (an open word on a tea, and on the types of the
 * teas that carry it, worked out), made (a type in the place it calls home), grown (a
 * plant in its home), bred (a plant from its parents), plant (a tea from its plant) and
 * tastes (a tea and the notes it tastes of).
 */
import web from './generated/wisdomGraph.json';
import { typeLeafPhoto } from '../lib/photoPlaces';
import { wisdomPageHref } from './reference/pageHref';
import type { DraftReferencePage } from './reference/claims';

export type NodeKind = 'place' | 'family' | 'type' | 'grade' | 'named' | 'plant' | 'tea' | 'note';
export type TieKind = 'sits' | 'kind' | 'found' | 'made' | 'tastes' | 'grown' | 'plant' | 'bred';

export interface WebNode {
  id: string;
  label: string;
  short: string;
  kind: NodeKind;
  href: string | null;
  parent?: string;
  /** Its name in characters, as the page or the tea carries it. */
  cn?: string;
  /** Its picture: a place's own trip photograph, a family's own dry leaf, a tea's first shop photograph. */
  photo?: string;
  /** Its tea type's dry leaf (public/photos/pour-leaves), shown faded only while it has no picture of its own. */
  leaf?: string;
}
export interface Tie { a: string; b: string; k: TieKind; derived?: boolean }
export interface ShopTeaInput {
  id: string;
  name: string;
  href: string;
  type: string;
  originRegion?: string;
  notes: string[];
  chineseName?: string;
  image?: string;
  /** The tea plants its record names. */
  plants?: string[];
}
export interface TeaFacts { placeIds: string[]; typeIds: string[]; grades: string[]; named: string[]; plants: string[]; words: Record<string, string[]> }

interface RawPage { id: string; label: string; kind: string; cn?: string; photo?: string; parent?: string; country?: string; kindOf?: string; open?: string; foundOn?: string[]; madeIn?: string[]; growsIn?: string; bredFrom?: string[]; leaf?: string }
const DATA = web as unknown as { countries: Array<{ id: string; name: string }>; pages: RawPage[]; teas: Array<{ id: string; pages: string[] }> };

const KIND: Record<string, NodeKind> = { major_region: 'place', tea_area: 'place', mountain: 'place', village: 'place', locality: 'place', tea_family: 'family', tea_type: 'type', leaf_grade: 'grade', named_tea: 'named', cultivar: 'plant' };
const TYPE_FALL: Record<string, string> = { 'Shou Puer': 'shou', 'Sheng Puer': 'sheng', Oolong: 'oolong', White: 'white', Red: 'red', Dark: 'dark', Green: 'green' };
const COUNTRY_CN: Record<string, string> = { china: '中國', taiwan: '臺灣', vietnam: '越南' };
/** The dry leaf a family's types and grades are shown with (public/photos/pour-leaves). */
const LEAF: Record<string, string> = { puer: 'sheng', sheng: 'sheng', shou: 'shou', oolong: 'oolong', red: 'red', dark: 'dark', white: 'white', green: 'green', yellow: 'yellow' };
const STOP = new Set('dark deep light long warm thick clean aged dried lingering lasting evolving roasted toasted'.split(' '));
const STEM: Record<string, string> = { woody: 'wood', earthy: 'earth' };

/** The words of a tasting note that can tie teas together: "dried apricot" gives apricot. */
export function noteWords(phrase: string): string[] {
  const p = phrase.toLowerCase().trim();
  if (p === 'plum blossom') return [p];
  return p.split(/\s+/).filter(word => word && !STOP.has(word)).map(word => STEM[word] ?? word);
}

export interface Web {
  N: Map<string, WebNode>;
  E: Tie[];
  teas: Map<string, TeaFacts>;
  /** Notes two or more teas share, most shared first. */
  shared: string[];
}

const shortOf = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/** Builds the web from the checked graph and the shop's teas. */
export function buildWeb(shop: ShopTeaInput[], ownPhotos: Record<string, string> = {}): Web {
  const N = new Map<string, WebNode>();
  const E: Tie[] = [];
  const raw = new Map(DATA.pages.map(page => [page.id, page]));
  for (const page of DATA.pages) {
    const kind = KIND[page.kind];
    if (!kind) continue;
    const photo = ownPhotos[page.id] ?? page.photo;
    N.set(page.id, {
      id: page.id, label: page.label, short: kind === 'plant' ? shortOf(page.label).split(',')[0] : shortOf(page.label), kind, href: wisdomPageHref(page.id, page.kind as DraftReferencePage['kind']),
      ...(page.cn ? { cn: page.cn } : {}), ...(photo ? { photo } : {}),
      ...(page.leaf ? { leaf: typeLeafPhoto(page.leaf) } : {}),
    });
  }
  // A country with its own page (Japan, Taiwan) is that page, so it never sits in a second copy of itself.
  const countryNode = (id: string) => N.get(id)?.kind === 'place' ? id : `c:${id}`;
  for (const country of DATA.countries) {
    if (N.has(countryNode(country.id))) continue;
    N.set(`c:${country.id}`, { id: `c:${country.id}`, label: country.name, short: country.name, kind: 'place', href: null, ...(COUNTRY_CN[country.id] ? { cn: COUNTRY_CN[country.id] } : {}) });
  }
  // Each node's one parent: the place or type above it.
  for (const node of N.values()) {
    const page = raw.get(node.id);
    if (!page) continue;
    const parent = page.parent && N.has(page.parent) ? page.parent
      : page.country && page.country !== node.id && N.has(countryNode(page.country)) ? countryNode(page.country)
      : page.kindOf && N.has(page.kindOf) ? page.kindOf : undefined;
    if (parent) { node.parent = parent; E.push({ a: node.id, b: parent, k: node.kind === 'place' ? 'sits' : 'kind' }); }
    // A plant sits under the place it grows in, so its line reads China, Fujian, Wuyi, Rou Gui.
    if (page.growsIn && N.has(page.growsIn)) { node.parent = page.growsIn; E.push({ a: node.id, b: page.growsIn, k: 'grown' }); }
    for (const plantId of page.bredFrom ?? []) if (N.has(plantId)) E.push({ a: node.id, b: plantId, k: 'bred' });
    for (const placeId of page.madeIn ?? []) if (N.has(placeId)) E.push({ a: node.id, b: placeId, k: 'made' });
  }
  // A family (and Sheng, Shou) is shown by its own dry leaf; a type, grade or named tea under it only borrows that leaf.
  for (const node of N.values()) {
    if (node.photo || node.leaf || node.kind === 'place' || node.kind === 'plant') continue;
    const leaf = [node.id, ...chainOf({ N }, node.id)].map(id => LEAF[id]).find(Boolean);
    if (leaf) node[LEAF[node.id] ? 'photo' : 'leaf'] = typeLeafPhoto(leaf);
  }
  const narrowest = (ids: string[]) => ids.filter(id => !ids.some(other => other !== id && chainOf({ N }, other).includes(id)));
  const placeByLabel = new Map([...N.values()].filter(node => node.kind === 'place').map(node => [node.short.toLowerCase(), node.id]));
  const entryPages = new Map(DATA.teas.map(tea => [tea.id, tea.pages]));

  const teas = new Map<string, TeaFacts>();
  const wordTeas = new Map<string, string[]>();
  for (const tea of shop) {
    const id = `t:${tea.id}`;
    const pages = new Set((entryPages.get(tea.id) ?? []).filter(pageId => N.has(pageId)));
    // The shop's own origin words reach a place page of the same name (Wuyi Mountains, Fujian).
    for (const part of (tea.originRegion ?? '').split(',')) {
      const placeId = placeByLabel.get(part.trim().toLowerCase());
      if (placeId) pages.add(placeId);
    }
    const list = [...pages];
    const of = (kinds: NodeKind[]) => list.filter(pageId => kinds.includes(N.get(pageId)!.kind));
    let typeIds = narrowest(of(['type', 'family']));
    if (!typeIds.length && TYPE_FALL[tea.type] && N.has(TYPE_FALL[tea.type])) typeIds = [TYPE_FALL[tea.type]];
    const words: Record<string, string[]> = {};
    for (const note of tea.notes) for (const word of noteWords(note)) (words[word] ??= []).push(note);
    const facts: TeaFacts = { placeIds: narrowest(of(['place'])), typeIds, grades: of(['grade']), named: of(['named']), plants: (tea.plants ?? []).filter(p => N.get(p)?.kind === 'plant'), words };
    teas.set(id, facts);
    N.set(id, { id, label: tea.name, short: tea.name, kind: 'tea', href: tea.href, ...(tea.chineseName ? { cn: tea.chineseName } : {}), ...(tea.image ? { photo: tea.image } : {}) });
    for (const word of Object.keys(words)) wordTeas.set(word, [...(wordTeas.get(word) ?? []), id]);
  }
  const shared = [...wordTeas.keys()].filter(word => wordTeas.get(word)!.length > 1)
    .sort((a, b) => wordTeas.get(b)!.length - wordTeas.get(a)!.length || a.localeCompare(b));
  for (const word of shared) N.set(`n:${word}`, { id: `n:${word}`, label: word, short: word, kind: 'note', href: null });
  for (const [id, facts] of teas) {
    for (const placeId of facts.placeIds) E.push({ a: id, b: placeId, k: 'sits' });
    for (const typeId of facts.typeIds) E.push({ a: id, b: typeId, k: 'kind' });
    for (const namedId of facts.named) E.push({ a: id, b: namedId, k: 'kind' });
    for (const plant of facts.plants) E.push({ a: id, b: plant, k: 'plant' });
    for (const grade of facts.grades) E.push({ a: grade, b: id, k: 'found' });
    for (const word of Object.keys(facts.words)) if (N.has(`n:${word}`)) E.push({ a: id, b: `n:${word}`, k: 'tastes' });
  }
  // Found on, worked out: the types of the teas that carry each grade or aroma.
  for (const node of N.values()) {
    if (node.kind !== 'grade') continue;
    const types = new Set<string>();
    for (const facts of teas.values()) if (facts.grades.includes(node.id)) facts.typeIds.forEach(type => types.add(type));
    for (const type of types) if (!E.some(tie => tie.a === node.id && tie.b === type)) E.push({ a: node.id, b: type, k: 'found', derived: true });
  }
  return { N, E, teas, shared };
}

/** The characters drawn large: the name without a leading year or count. */
export function brushName(node: Pick<WebNode, 'cn'> | undefined): string {
  const cn = node?.cn?.replace(/^[0-9０-９年代\s]+/, '') ?? '';
  return /[\u3400-\u9fff]/.test(cn) ? cn : '';
}

export function chainOf(webData: Pick<Web, 'N'>, id: string): string[] {
  const out: string[] = [];
  let at = webData.N.get(id)?.parent;
  while (at && !out.includes(at)) { out.push(at); at = webData.N.get(at)?.parent; }
  return out;
}

/** The teas under a node: in a place or below it, of a type or its kinds, carrying a word. */
export function teasUnder(webData: Web, id: string): string[] {
  const node = webData.N.get(id);
  if (!node) return [];
  if (node.kind === 'tea') return [id];
  const out: string[] = [];
  for (const [teaId, facts] of webData.teas) {
    const within = (ids: string[]) => ids.some(other => other === id || chainOf(webData, other).includes(id));
    if ((node.kind === 'place' && within(facts.placeIds))
      || ((node.kind === 'type' || node.kind === 'family') && within(facts.typeIds))
      || (node.kind === 'grade' && facts.grades.includes(id))
      || (node.kind === 'plant' && facts.plants.includes(id))
      || (node.kind === 'named' && facts.named.includes(id))
      || (node.kind === 'note' && facts.words[node.label])) out.push(teaId);
  }
  return out;
}

/** The notes the teas under a node share, by how many carry each. */
export function noteCounts(webData: Web, id: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const teaId of teasUnder(webData, id)) for (const word of Object.keys(webData.teas.get(teaId)!.words)) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

export function mapHref(id: string, view?: 'named'): string {
  return `/wisdom/map?at=${encodeURIComponent(id)}${view ? `&view=${view}` : ''}`;
}

/** What the map shows only Adrian: where a chain stops short (idea 4). */
export interface WebGap { node: WebNode; why: string }
export function webGaps(webData: Web): { shallow: WebGap[]; open: WebGap[]; empty: WebGap[] } {
  const byLabel = (a: WebGap, b: WebGap) => a.node.label.localeCompare(b.node.label);
  const shallow: WebGap[] = [];
  for (const [teaId, facts] of webData.teas) {
    const node = webData.N.get(teaId)!;
    if (!facts.placeIds.length) { shallow.push({ node, why: 'No place page yet' }); continue; }
    const deeper = facts.placeIds.find(placeId => [...webData.N.values()].some(other => other.kind === 'place' && other.parent === placeId));
    if (deeper) shallow.push({ node, why: `Stops at ${webData.N.get(deeper)!.label}, which has places within it` });
  }
  const pages = [...webData.N.values()].filter(node => !node.id.includes(':'));
  const open = pages.filter(node => node.kind === 'grade' && !node.parent && !webData.E.some(tie => tie.a === node.id && tie.k === 'found'))
    .map(node => ({ node, why: 'Open to any tea, found on none yet' }));
  const empty = pages.filter(node => !teasUnder(webData, node.id).length).map(node => ({ node, why: 'No shop tea ties to it yet' }));
  return { shallow: shallow.sort(byLabel), open: open.sort(byLabel), empty: empty.sort(byLabel) };
}
