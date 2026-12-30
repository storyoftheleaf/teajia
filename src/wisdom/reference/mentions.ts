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
import { escapeTerm, splitTerms, type TermIndex } from '../../lib/glossaryTerms';
import type { DraftReferencePage, PublicClaim } from './claims';
import { YIXING_CLAYS, yixingClayHref } from '../yixingClays';
import { splitLead } from './pageLeads';
import { wisdomPageHref } from './pageHref';
import { GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_PAGES, wisdomDerived } from './wisdomData';

type Page = Pick<DraftReferencePage, 'id' | 'kind' | 'label'>;
type Claim = Pick<PublicClaim, 'claimId' | 'pageId' | 'sectionKey' | 'text'>;

/** A piece of a sentence. With `to` it is a name that opens something. */
export interface Piece { text: string; to?: { id: string; href: string } }

/** Other names the stories use for a page, beyond its label. */
const ALSO: Record<string, string[]> = {
  'ailao-mountain': ['Ailao Mountains', 'Ailao'], 'anji-bai-cha': ['Anji Baicha', 'Anji white tea'], banzhang: ['Lao Banzhang'], 'bi-luo-chun': ['Dongting Bi Luo Chun', 'Biluochun'],
  'da-hong-pao': ['Big Red Robe'], dancong: ['Fenghuang Dancong', 'Dancongs', 'Dancong'], 'dongting-mountains-suzhou': ['Dongting hills'],
  gaba: ['GABA tea'], 'golden-flower': ['golden flower'], 'greater-yiwu': ['Yiwu'], huangshan: ['Yellow Mountain'], 'jinuo-mountain': ['Youle', 'Jinuo Mountains'],
  'kunlu-mountain': ['Kunlu'], lapsang: ['Lapsang'], 'li-shan': ['Lishan', 'Pear Mountain'], 'long-jing-43': ['Longjing 43'], longjing: ['West Lake Longjing', 'Dragon Well'],
  'mengding-mountain-ya-an': ['Meng Mountain'], 'menghai-county': ['Menghai'], 'moc-chau-son-la': ['Son La'], 'nannuo-mountain': ['Nannuo'],
  oolong: ['oolong', 'oolongs'], 'oriental-beauty': ['Dongfang Meiren'], 'pu-er-city-yunnan': ['Pu’er prefecture', 'town of Pu’er'], puer: ['pu’er', 'pu-erh', 'Pu-erh'], 'qi-zi-bing': ['seven-son cake', 'Seven Son Cake'],
  'shan-lin-xi-nantou': ['Shanlinxi'], sheng: ['sheng', 'raw pu’er', 'sheng pu’er'], shou: ['shou', 'ripe pu’er', 'shou pu’er'], tieguanyin: ['Anxi Tieguanyin'],
  tongqinghao: ['Tong Qing Hao'], 'tuo-cha': ['tuo cha', 'tuocha'], 'wuliang-mountain': ['Wuliang Mountains', 'Wuliang'], 'wuyi-mountains': ['Wuyi', 'Wuyishan'],
  yancha: ['rock tea', 'rock teas', 'yancha'], yunnan: ['Yunnan'],
  matcha: ['matcha'], sencha: ['sencha'], gyokuro: ['gyokuro'], hojicha: ['hojicha'], genmaicha: ['genmaicha'], gushu: ['gushu'],
};
/** Labels that are plain words in a sentence, never a name there. */
const PLAIN = new Set(['Wild', 'Organic', 'High mountain', 'Tender bud', 'Garden bushes', 'Wet storage', 'Single bush', 'Shou']);
/**
 * People and places that run through several stories and have no page. Their name opens the
 * search, which already gathers every sentence about them. mentions.test.ts holds each to two pages.
 */
export const THREADS = [
  'Zhuge Liang', 'Li Zai Ping', 'Wu Zhenduo', 'Zhang Tianfu', 'Cao Dangzhai', 'Wu Lizhen', 'Zhang Naimiao', 'Wang Dan', 'Robert Fortune', 'Lin Fengchi',
  'Yu Ganchen', 'Wu Juenong', 'Xie Zhengan', 'Wang Shuijin', 'Wei Jingshi', 'Tea Horse Road', 'Six Great Tea Mountains',
];
/** The Yixing clays, which have their own page beside the tea pages. The clay called Da Hong Pao gives its name up to the tea. */
export const clayMention = (id: string) => `clay:${id}`;
const CLAYS = YIXING_CLAYS.filter(clay => clay.id !== 'da-hong-pao').map(clay => ({
  id: clayMention(clay.id), href: yixingClayHref(clay.id),
  names: [clay.name, clay.stockName, clay.id === 'zi-ni' && 'Purple clay'].flatMap(name => (name ? [name, name.toLowerCase(), name.charAt(0) + name.slice(1).toLowerCase()] : [])),
}));
export const threadHref = (name: string) => `/wisdom?q=${encodeURIComponent(name)}`;

/** A name followed by one of these is another thing's name: the Taiwan Strait, Shifeng temple in Yongchun. */
const OTHER_THING = 'Strait|Prefecture|Company|Tea Company|University|Museum|Journal|River|Railway|Zhuang|District|City|Ryokuho|temple';
/** A name after one of these is part of another: Dao Zhengyan, ye sheng, Fo shou. */
const OTHER_BEFORE = 'Dao|Ye|ye|Fo';
/** Pages that say a name and mean something else by it: Alishan's own village of Taiping and the Taiping war, a Lion Peak in Yongchun, leaf that smells of rice, Assam the Indian state where the page is the plant, Menghai the factory where the page is the county,
 * a green character for tea on a wrapper, a Cantonese shop's wet "red tea". */
const NOT_HERE: Record<string, string[]> = {
  'hanoi-lotus-tea': ['west-lake-hangzhou'],
  alishan: ['taiping-county-anhui'], 'jiu-qu-hong-mei': ['taiping-county-anhui'], 'yongchun-fo-shou': ['shifeng-mountain-hangzhou'], 'shui-xian': ['sticky-rice'], india: ['assam'], red: ['assam'],
  '7572': ['menghai-county'], shou: ['menghai-county'], 'kunming-tea-factory': ['menghai-county', 'red'], 'zhong-cha-pai': ['green'],
};

const same = (name: string) => name.replace(/’/g, "'");

/** A label's own names, without its quotes and brackets: its first name, then any after a comma. */
export const labelNames = (label: string) => label.replace(/^"|"$/g, '').replace(/\s*\([^)]*\)/g, '').split(', ');

/** Every way a page's label is said: its first name, the one in brackets, a second name after a comma. */
export function namesOf(page: Page): string[] {
  const label = page.label.replace(/^"|"$/g, '');
  const inside = /\(([^)]*)\)/.exec(label)?.[1];
  const [first, ...rest] = labelNames(page.label);
  const names = [first, ...rest.filter(name => /^\p{Lu}/u.test(name)), ...(inside && inside !== 'seed grown population' ? inside.split(', ') : [])];
  // "White tea", "Mother tree": a kind of thing, said in small letters inside a sentence.
  if (!PLAIN.has(first) && /^\p{Lu}[\p{Ll}\p{M}]+ \p{Ll}/u.test(first) && /^(leaf_grade|tea_family|tea_type)$/.test(page.kind)) names.push(first.charAt(0).toLowerCase() + first.slice(1));
  return [...names, ...(ALSO[page.id] ?? [])].filter(name => name.length > 2 && !PLAIN.has(name));
}

/** The names as the glossary's term matcher reads them (splitTerms), matched as written: case tells a name from a word. */
interface Names extends TermIndex { href: Map<string, string> }
function namesIn(pages: readonly Page[], threads: readonly string[]): Names {
  const byForm = new Map<string, string>();
  const href = new Map<string, string>();
  const twice = new Set<string>();
  for (const page of pages) {
    const to = wisdomPageHref(page.id, page.kind);
    if (!to) continue;
    href.set(page.id, to);
    for (const name of namesOf(page).map(same)) {
      const other = byForm.get(name);
      if (other && other !== page.id) twice.add(name);
      else byForm.set(name, page.id);
    }
  }
  // A name two pages answer to opens neither.
  for (const name of twice) byForm.delete(name);
  for (const name of threads) {
    byForm.set(same(name), `thread:${name}`);
    href.set(`thread:${name}`, threadHref(name));
  }
  for (const clay of CLAYS) {
    for (const name of clay.names) byForm.set(name, clay.id);
    href.set(clay.id, clay.href);
  }
  const longestFirst = [...byForm.keys()].sort((a, b) => b.length - a.length).map(escapeTerm);
  const regex = new RegExp(`(?<![\\p{L}\\p{N}’'-]|\\b(?:${OTHER_BEFORE}) )(${longestFirst.join('|')})(?![\\p{L}\\p{N}-]|['’](?!s\\b)\\p{L}| (?:${OTHER_THING})\\b)`, 'gu');
  return { byForm, href, regex, key: same };
}

/** The text in pieces, each name not yet in `seen` opening its page. */
function cut(text: string, names: Names, seen: Set<string>): Piece[] {
  return splitTerms(text, names, seen).map(part => (typeof part === 'string'
    ? { text: part }
    : { text: part.text, to: { id: part.termId, href: names.href.get(part.termId)! } }));
}

export interface Mentions {
  /** A claim's text in pieces, by claim id. */
  pieces: Map<string, Piece[]>;
  /** Any other text in pieces, such as a bush's story; `own` are the pages it stands on. */
  cut: (text: string, own: readonly string[]) => Piece[];
  /** The same for texts read one after another: a name opens in the first that says it. */
  cutAll: (texts: readonly string[], own: readonly string[]) => Piece[][];
  /** The pages a page names, in the order it names them. */
  names: Map<string, string[]>;
}

export function buildMentions(pages: readonly Page[], claims: readonly Claim[]): Mentions {
  const said = new Map<string, Claim[]>();
  for (const claim of claims) said.set(claim.pageId, [...(said.get(claim.pageId) ?? []), claim]);
  const written = pages.filter(page => said.has(page.id));
  const names = namesIn(written, THREADS);
  const notHere = (ids: readonly string[]) => ids.flatMap(id => NOT_HERE[id] ?? []);
  const cutAll: Mentions['cutAll'] = (texts, own) => {
    const seen = new Set([...own, ...notHere(own)]);
    return texts.map(text => cut(text, names, seen));
  };
  const out: Mentions = { pieces: new Map(), cut: (text, own) => cutAll([text], own)[0], cutAll, names: new Map() };

  for (const page of written) {
    const skip = new Set([page.id, ...notHere([page.id])]);
    const seen = new Set(skip);
    const { lead, rest } = splitLead(page.id, said.get(page.id)!.map(claim => ({ ...claim, id: claim.claimId })));
    for (const claim of [...(lead ? [lead] : []), ...rest]) out.pieces.set(claim.claimId, cut(claim.text, names, seen));
    out.names.set(page.id, [...seen].filter(id => !skip.has(id)));
  }
  return out;
}

export const mentions = wisdomDerived(() => buildMentions(GENERATED_TEA_REFERENCE_PAGES, GENERATED_CLAIMS));
