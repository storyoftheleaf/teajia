/**
 * How Tea Wisdom's pages speak of each other (Adrian, 2026-12-30: "bring them all back
 * together... interconnect them"). A page's own sentences name other pages: the mountain
 * in a tree's story, the tea in a town's. Read here and nowhere stored, so a story written
 * tomorrow is tied in the moment it is on a page.
 *
 * The first time a page names another, the name opens it.
 *
 * `buildMentions` is pure: it is handed the pages and claims. `mentions()` is the site's own,
 * ready once wisdomData.ts is filled.
 */
import type { DraftReferencePage, PublicClaim } from './claims';
import { splitLead } from './pageLeads';
import { wisdomPageHref } from './pageHref';
import { GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_PAGES, wisdomDerived } from './wisdomData';

type Page = Pick<DraftReferencePage, 'id' | 'kind' | 'label'>;
type Claim = Pick<PublicClaim, 'claimId' | 'pageId' | 'sectionKey' | 'text'>;

/** A piece of a sentence. With `to` it is a name that opens something. */
export interface Piece { text: string; to?: { id: string; href: string } }

/** Other names the stories use for a page, beyond its label. */
const ALSO: Record<string, string[]> = {
  'ailao-mountain': ['Ailao Mountains', 'Ailao'], 'anji-bai-cha': ['Anji Baicha'], banzhang: ['Lao Banzhang'], 'bi-luo-chun': ['Dongting Bi Luo Chun', 'Biluochun'],
  'da-hong-pao': ['Big Red Robe'], dancong: ['Fenghuang Dancong', 'Dancongs', 'Dancong'], 'dongting-mountains-suzhou': ['Dongting hills'],
  gaba: ['GABA tea'], 'golden-flower': ['golden flower'], 'greater-yiwu': ['Yiwu'], huangshan: ['Yellow Mountain'], 'jinuo-mountain': ['Youle', 'Jinuo Mountains'],
  'kunlu-mountain': ['Kunlu'], lapsang: ['Lapsang'], 'li-shan': ['Lishan', 'Pear Mountain'], longjing: ['West Lake Longjing', 'Dragon Well'],
  'mengding-mountain-ya-an': ['Meng Mountain'], 'menghai-county': ['Menghai'], 'moc-chau-son-la': ['Son La'], 'nannuo-mountain': ['Nannuo'],
  oolong: ['oolong', 'oolongs'], 'oriental-beauty': ['Dongfang Meiren'], puer: ['pu’er', 'pu-erh', 'Pu-erh'], 'qi-zi-bing': ['seven-son cake', 'Seven Son Cake'],
  'shan-lin-xi-nantou': ['Shanlinxi'], sheng: ['sheng', 'raw pu’er', 'sheng pu’er'], shou: ['shou', 'ripe pu’er', 'shou pu’er'], tieguanyin: ['Anxi Tieguanyin'],
  tongqinghao: ['Tong Qing Hao'], 'tuo-cha': ['tuo cha', 'tuocha'], 'wuliang-mountain': ['Wuliang Mountains', 'Wuliang'], 'wuyi-mountains': ['Wuyi', 'Wuyishan'],
  yancha: ['rock tea', 'rock teas', 'yancha'], yunnan: ['Yunnan'],
  matcha: ['matcha'], sencha: ['sencha'], gyokuro: ['gyokuro'], hojicha: ['hojicha'], genmaicha: ['genmaicha'], gushu: ['gushu'],
};
/** Labels that are plain words in a sentence, never a name there. */
const PLAIN = new Set(['Wild', 'Organic', 'High mountain', 'Tender bud', 'Garden bushes', 'Wet storage', 'Single bush', 'Shou']);
/**
 * People and roads that run through several stories and have no page. Their name opens the
 * search, which already gathers every sentence about them. mentions.test.ts holds each to two pages.
 */
export const THREADS = [
  'Zhuge Liang', 'Li Zai Ping', 'Wu Zhenduo', 'Zhang Tianfu', 'Cao Dangzhai', 'Wu Lizhen', 'Zhang Naimiao', 'Wang Dan', 'Robert Fortune', 'Lin Fengchi',
  'Yu Ganchen', 'Wu Juenong', 'Xie Zhengan', 'Wang Shuijin', 'Wei Jingshi', 'Tea Horse Road', 'Six Great Tea Mountains',
];
export const threadHref = (name: string) => `/wisdom?q=${encodeURIComponent(name)}`;

/** A place name followed by one of these is another thing's name: the Taiwan Strait, Pu'er Prefecture. */
const OTHER_THING = 'Strait|Prefecture|Company|University|Museum|Journal|River|Railway|Zhuang|District|City';

const same = (name: string) => name.replace(/’/g, "'");
const escape = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]");

/** Every way a page's label is said: its first name, the one in brackets, a second name after a comma. */
export function namesOf(page: Page): string[] {
  const label = page.label.replace(/^"|"$/g, '');
  const inside = /\(([^)]*)\)/.exec(label)?.[1];
  const [first, ...rest] = label.replace(/\s*\([^)]*\)/g, '').split(', ');
  const names = [first, ...rest.filter(name => /^\p{Lu}/u.test(name)), ...(inside && inside !== 'seed grown population' ? inside.split(', ') : [])];
  // "White tea", "Mother tree": a kind of thing, said in small letters inside a sentence.
  if (!PLAIN.has(first) && /^\p{Lu}[\p{Ll}\p{M}]+ \p{Ll}/u.test(first) && /^(leaf_grade|tea_family|tea_type)$/.test(page.kind)) names.push(first.charAt(0).toLowerCase() + first.slice(1));
  return [...names, ...(ALSO[page.id] ?? [])].filter(name => name.length > 2 && !PLAIN.has(name));
}

interface Names { pattern: RegExp; to: Map<string, { id: string; href: string }> }
function namesIn(pages: readonly Page[], threads: readonly string[]): Names {
  const to = new Map<string, { id: string; href: string }>();
  const twice = new Set<string>();
  for (const page of pages) {
    const href = wisdomPageHref(page.id, page.kind);
    if (!href) continue;
    for (const name of namesOf(page).map(same)) {
      const other = to.get(name);
      if (other && other.id !== page.id) twice.add(name);
      else to.set(name, { id: page.id, href });
    }
  }
  // A name two pages answer to opens neither.
  for (const name of twice) to.delete(name);
  for (const name of threads) to.set(same(name), { id: `thread:${name}`, href: threadHref(name) });
  const longestFirst = [...to.keys()].sort((a, b) => b.length - a.length).map(escape);
  return { to, pattern: new RegExp(`(?<![\\p{L}\\p{N}’'-]|\\b(?:Dao|Ye) )(${longestFirst.join('|')})(?![\\p{L}\\p{N}-]|['’](?!s\\b)\\p{L}| (?:${OTHER_THING})\\b)`, 'gu') };
}

/** The text in pieces, each name not yet in `seen` opening its page. */
function cut(text: string, names: Names, seen: Set<string>): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  for (const match of text.matchAll(names.pattern)) {
    const to = names.to.get(same(match[1]))!;
    if (seen.has(to.id)) continue;
    seen.add(to.id);
    if (match.index > from) pieces.push({ text: text.slice(from, match.index) });
    pieces.push({ text: match[1], to });
    from = match.index + match[1].length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}

export interface Mentions {
  /** A claim's text in pieces, by claim id. */
  pieces: Map<string, Piece[]>;
  /** Any other text in pieces, such as a bush's story; `own` are the pages it stands on. */
  cut: (text: string, own: readonly string[]) => Piece[];
  /** The pages a page names, in the order it names them. */
  names: Map<string, string[]>;
}

export function buildMentions(pages: readonly Page[], claims: readonly Claim[]): Mentions {
  const said = new Map<string, Claim[]>();
  for (const claim of claims) said.set(claim.pageId, [...(said.get(claim.pageId) ?? []), claim]);
  const written = pages.filter(page => said.has(page.id));
  const names = namesIn(written, THREADS);
  const out: Mentions = { pieces: new Map(), cut: (text, own) => cut(text, names, new Set(own)), names: new Map() };

  for (const page of written) {
    const own = new Set([page.id]);
    const seen = new Set(own);
    const { lead, rest } = splitLead(page.id, said.get(page.id)!.map(claim => ({ ...claim, id: claim.claimId })));
    for (const claim of [...(lead ? [lead] : []), ...rest]) out.pieces.set(claim.claimId, cut(claim.text, names, seen));
    out.names.set(page.id, [...seen].slice(1));
  }
  return out;
}

export const mentions = wisdomDerived(() => buildMentions(GENERATED_TEA_REFERENCE_PAGES, GENERATED_CLAIMS));
