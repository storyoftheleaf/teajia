/**
 * Where a Tea Wisdom page leads when it ends (Adrian, 2026-12-30, "B: the next story"):
 * one story to read next, three more close by, and the clay people pour its tea in.
 *
 * Worked out from what the pages already say: who names whom (mentions.ts) and the ties of
 * the web (web.ts). The stories make one long walk, so a reader who keeps going meets a new
 * one each time instead of turning in a circle.
 */
import { buildWeb, chainOf, type Web } from '../web';
import type { DraftReferencePage, PublicClaim } from './claims';
import { labelNames, mentions, type Mentions } from './mentions';
import { wisdomPageHref } from './pageHref';
import { PAGE_LEADS, splitLead } from './pageLeads';
import { GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_PAGES, wisdomDerived } from './wisdomData';

type Page = Pick<DraftReferencePage, 'id' | 'kind' | 'label' | 'nativeName'>;
type Claim = Pick<PublicClaim, 'claimId' | 'pageId' | 'sectionKey' | 'text'>;

/** A page as the end of another one shows it. */
export interface Door { id: string; href: string; name: string; chineseName?: string; line: string }
export interface Ending {
  /** The stories to go on to, the best first; the rest stand in when the owner has hidden it. */
  next: Door[];
  more: Door[];
  /** The place or kind the three share, by name. */
  shared?: string;
  /** The clay its tea is poured in, and that tea's page. */
  clay?: { id: string; tea: string };
}

/** The clay each kind of tea is poured in, by what yixingClays.ts says of its teas. nextStory.test.ts holds the two together. */
export const CLAY_FOR_TEA: Record<string, string> = {
  tieguanyin: 'zi-ni', 'tie-guan-yin': 'zi-ni', dark: 'zi-ni', shou: 'zi-ni', dancong: 'zhu-ni', yancha: 'zhu-ni', green: 'duan-ni', white: 'duan-ni', yellow: 'duan-ni',
};

const TEA_OF_HOME: Record<string, string> = { 'phoenix-mountain': 'dancong', 'wuyi-mountains': 'yancha' };
/** Pages that name no other and are named by none. */
const LONELY: Record<string, string> = { wild: 'da-li-cha', 'valle-del-cauca': 'darjeeling' };

const nameOf = (page: Page) => labelNames(page.label)[0];

/** Pages whose own line only makes sense once you are reading them: the sentence of theirs that opens them from outside. */
export const FROM_OUTSIDE: Record<string, string> = {
  'gong-ting': 'Because so little of a batch qualifies, it is the scarcest and usually the dearest ripe grade.',
  mahei: 'The village stands inside the forest, with old tea trees among the other trees.',
  'malaysian-returned-liu-bao': 'Liu Bao made in Guangxi travelled overseas, and older tea later found buyers back in China.',
  'liu-bao': 'After about ten years the trade counts a Liu Bao as aged.',
  dali: 'In 1639 the tea at Gantong temple, on the mountain above Dali, came out rather dark.',
  cangwu: 'Cangwu is known for one tea, Liu Bao, and for being where it began.',
  'bi-luo-chun-qunti': 'The bushes stand among fruit trees, and no two need be alike in leaf, timing or chemistry.',
  mansong: 'Mansong tea is so sweet that people compare it to water with honey in it.',
  jianyang: 'At Shuiji, in Jianyang, stood the Jian kilns, known for black-glazed tea bowls.',
  kanayamidori: 'Its place in the family tree is larger than its place in the fields.',
  benifuki: 'Benifuki is a Japanese tea cultivar bred at Makurazaki in Kagoshima for black and partly oxidised tea, and released in 1993.',
  koshun: 'The name is the fragrance of Suruga.',
  'yi-bang-village-yunnan': 'Most old tea in southern Yunnan has big leaves. Yibang is known for small ones.',
  'phoenix-mountain': 'The mountain is known for tea trees that stand where they have grown for hundreds of years, left unpruned so that they grow tall and send roots deep into the granite.',
};

const LONGEST = 170;
/** The page's own line, else the first sentence of the story it opens on, where that is short enough to stand alone. */
function lineOf(page: Page, claims: readonly Claim[]): string | undefined {
  const outside = FROM_OUTSIDE[page.id];
  if (outside && claims.some(claim => claim.text.includes(outside))) return outside;
  const line = PAGE_LEADS[page.id]?.line;
  if (line) return line;
  const { lead } = splitLead(page.id, claims.map(claim => ({ ...claim, id: claim.claimId })));
  const first = lead && /^.+?[.!?][”"’']?(?=\s|$)/su.exec(lead.text)?.[0];
  return first && first.length <= LONGEST ? first : undefined;
}

export function buildEndings(pages: readonly Page[], claims: readonly Claim[], said: Mentions, web: Web): Map<string, Ending> {
  const claimsOf = new Map<string, Claim[]>();
  for (const claim of claims) claimsOf.set(claim.pageId, [...(claimsOf.get(claim.pageId) ?? []), claim]);
  const doors = new Map<string, Door>();
  for (const page of pages) {
    const href = wisdomPageHref(page.id, page.kind);
    const line = claimsOf.has(page.id) && lineOf(page, claimsOf.get(page.id)!);
    if (href && line) doors.set(page.id, { id: page.id, href, name: nameOf(page), ...(page.nativeName ? { chineseName: page.nativeName.replace(/^"|"$/g, '') } : {}), line });
  }

  const labels = new Map(pages.map(page => [page.id, nameOf(page)]));
  const names = new Map(pages.map(page => [page.id, new Set(said.names.get(page.id) ?? [])]));
  const tied = new Map<string, Set<string>>();
  for (const { a, b } of web.E) for (const [from, to] of [[a, b], [b, a]]) tied.set(from, (tied.get(from) ?? new Set()).add(to));
  const chains = new Map(pages.map(page => [page.id, chainOf(web, page.id)]));
  const threads = new Map(pages.map(page => [page.id, [...names.get(page.id)!].filter(name => name.startsWith('thread:'))]));

  /** How much one page has to do with another. */
  const near = (from: string, to: string): number => {
    const mine = names.get(from)!, theirs = names.get(to)!;
    const above = chains.get(from)!, over = chains.get(to)!;
    let score = 0;
    if (mine.has(to)) score += 4;
    if (theirs.has(from)) score += 3;
    // Its line already speaks of this page: the bush shown in place of the real Da Hong Pao.
    if (doors.get(to)!.line.includes(labels.get(from)!)) score += 4;
    if (LONELY[from] === to) score += 1;
    if (tied.get(from)?.has(to)) score += 2;
    if (above[0] && above[0] === over[0]) score += 3;
    else if (above.some(id => over.includes(id) && !id.startsWith('c:'))) score += 1;
    score += 2 * threads.get(from)!.filter(name => theirs.has(name)).length;
    return score;
  };
  const isStory = (id: string) => Boolean(PAGE_LEADS[id]?.line);
  const ranked = new Map(pages.filter(page => names.has(page.id)).map(page => [page.id, [...doors.keys()]
    .filter(id => id !== page.id)
    .map(id => ({ id, score: near(page.id, id) }))
    .filter(({ score }) => score > 0)
    .map(({ id, score }) => ({ id, score: score + (isStory(id) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score || Number(a.id < page.id) - Number(b.id < page.id) || a.id.localeCompare(b.id))]));

  // The walk: the closest pairs of stories join first; no story is walked to twice, and no join closes a circle.
  const next = new Map<string, string>();
  const taken = new Set<string>();
  const endOf = (id: string): string => { let at = id; while (next.has(at)) at = next.get(at)!; return at; };
  const pairs = [...ranked].filter(([from]) => isStory(from))
    .flatMap(([from, list]) => list.filter(({ id }) => isStory(id)).map(({ id, score }) => ({ from, to: id, score })))
    .sort((a, b) => b.score - a.score || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  for (const { from, to } of pairs) {
    if (next.has(from) || taken.has(to) || endOf(to) === from) continue;
    next.set(from, to);
    taken.add(to);
  }

  /** Whether the walk from one page comes back to another. */
  const comesBack = (from: string, to: string) => {
    const met = new Set<string>();
    for (let at: string | undefined = from; at && !met.has(at); at = next.get(at)) { if (at === to) return true; met.add(at); }
    return false;
  };

  /** Its own kind of tea; a plant's is what its home mountain makes of it. Japan's teas have pots of their own. */
  const teaOf = (id: string): string | undefined => {
    const above = chains.get(id)!;
    if (above.includes('japan') || tied.get(id)?.has('japan') || web.N.get(id)?.kind === 'place') return undefined;
    return [id, ...above].map(name => (name in CLAY_FOR_TEA ? name : TEA_OF_HOME[name])).find(Boolean);
  };

  const out = new Map<string, Ending>();
  for (const [id, list] of ranked) {
    const chosen = next.get(id);
    const rest = list.map(entry => entry.id).filter(other => other !== chosen);
    // The end of a walk goes on to another one before it turns back on itself, and to the page just left last of all.
    const turnsBack = (other: string) => (next.get(other) === id ? 2 : Number(comesBack(other, id)));
    const order = chosen ? [chosen, ...rest] : [...rest].sort((a, b) => turnsBack(a) - turnsBack(b));
    const [first, ...others] = order;
    if (first) next.set(id, first);
    const parent = chains.get(id)![0];
    // A page with few neighbours borrows its next story's.
    for (const { id: other } of ranked.get(first) ?? []) if (others.length < 6 && other !== id && !order.includes(other)) others.push(other);
    const siblings = parent && !parent.startsWith('c:') ? others.filter(other => chains.get(other)![0] === parent) : [];
    const together = siblings.length >= 3;
    const tea = teaOf(id);
    out.set(id, {
      next: first ? [first, ...others.slice(0, 3)].map(other => doors.get(other)!) : [],
      more: (together ? siblings : others).slice(0, 6).map(other => doors.get(other)!),
      ...(together ? { shared: web.N.get(parent)!.short } : {}),
      ...(tea ? { clay: { id: CLAY_FOR_TEA[tea], tea } } : {}),
    });
  }
  return out;
}

export const endings = wisdomDerived(() => buildEndings(GENERATED_TEA_REFERENCE_PAGES, GENERATED_CLAIMS, mentions(), buildWeb([])));
