/**
 * Search across Tea Wisdom the way people talk (Adrian, 2026-12-29, "the way in":
 * "smoky" finds Lapsang). A name still answers first; after the names come the pages
 * whose own sentences say it, each with the sentence that does.
 *
 * Pure: it is handed the pages, claims and bush stories (wisdomSearchData.ts loads them
 * after the page) and the name hits of `searchHoldings`, which itself reads no prose.
 */
import type { DraftReferencePage, PublicClaim } from './claims';
import { wisdomPageHref } from './pageHref';
import { nameWordKind } from './nameWordKind';

export type FoundGroup = 'teas' | 'places' | 'plants' | 'words' | 'makers';
export const FOUND_GROUPS: Record<FoundGroup, string> = {
  teas: 'Teas', places: 'Places', plants: 'Plants', words: 'Words and ways of making', makers: 'Makers and marks',
};
const GROUP_ORDER = Object.keys(FOUND_GROUPS) as FoundGroup[];

/** A sentence in pieces, the ones that answer the search marked. */
export type LitText = Array<{ text: string; lit: boolean }>;

export interface Found {
  href: string;
  /** Its id in the web (pictures, characters). A bush story carries its plant's, else its type's. */
  at?: string;
  name: string;
  chineseName?: string;
  /** What it belongs to, in a few words. */
  under?: string;
  words?: LitText;
  score: number;
}
export interface FoundIn { group: FoundGroup; label: string; hits: Found[] }

/** A name hit from the lists (`searchHoldings`): the holding's label decides its group. */
export interface NameHit { name: string; chineseName?: string; holding: string; to: string; where?: string }

export interface BushStory { name: string; native?: string; meaning?: string; teaser?: string; leaf?: string; story: string; plant?: string; facts?: string[][]; typeId: string }
export interface GlossaryWord { id: string; term: string; chineseCharacters?: string; aliases?: string[]; definition: string; wisdomHref?: string }
export interface SearchPage { id: string; kind: string; label: string; nativeName?: string; parentId?: string | null }

const HOLDING_GROUP: Record<string, FoundGroup> = {
  Types: 'teas', Named: 'teas', Plants: 'plants', Regions: 'places', Origins: 'places', Producers: 'makers', Marks: 'makers', Styles: 'words',
};

// ─── Words ───────────────────────────────────────────────────────────────────

const FILLER = new Set('a an the of in on at to and or for with is are it its that this these which what who like tastes taste tasting smells smell smelling something some very tea teas me i my'.split(' '));
/** Words with one meaning and two roots. */
const SAME: Record<string, string> = { floral: 'flower', florals: 'flower', flowery: 'flower', fruity: 'fruit', black: 'black', woody: 'wood', wooden: 'wood', earthy: 'earth', earthen: 'earth' };

const plain = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const WORD = /[\p{L}\p{N}]+/gu;
/** Han, kana: searched as written, since they carry no spaces. */
const HAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

const single = (word: string) => word.replace(/([bdfgklmnprtz])\1$/, '$1');

/** The part a word shares with its relatives: smoky, smoke, smoked and smokiness all give "smok". */
export function stem(raw: string): string {
  let word = plain(raw);
  if (SAME[word]) return SAME[word];
  if (word.length < 4 || word.endsWith('less')) return word;
  word = word.replace(/iness$/, 'y').replace(/ness$/, '').replace(/ie[sd]$/, 'y').replace(/(ss|x|z|ch|sh)es$/, '$1');
  if (/[^sui]s$/.test(word)) word = word.slice(0, -1);
  const cut = /^(.*[aeiouy].*)(?:ing|ed)$/.exec(word)?.[1];
  if (cut && cut.length > 2) word = single(cut);
  if (word.length > 3 && /[^aeiou]y$/.test(word)) word = single(word.slice(0, -1));
  if (word.length > 3 && word.endsWith('e')) word = word.slice(0, -1);
  return SAME[word] ?? word;
}

const wordsOf = (text: string) => (plain(text.replace(/[’']s\b/g, '')).match(WORD) ?? []);
const joined = (text: string) => wordsOf(text).join('');

interface Asked { whole: string; tight: string; han: boolean; stems: string[]; last: string }
function ask(query: string): Asked | null {
  const all = wordsOf(query);
  if (!all.length) return null;
  const said = all.filter(word => !FILLER.has(word));
  const words = said.length ? said : all;
  return { whole: all.join(' '), tight: all.join(''), han: HAN.test(query), stems: words.map(stem), last: words[words.length - 1] };
}

/** The last word is still being typed: from three letters its beginning is enough. */
const answers = (asked: Asked, index: number, word: string, wordStem: string) =>
  wordStem === asked.stems[index] || (index === asked.stems.length - 1 && asked.last.length > 2 && word.startsWith(asked.last) && !word.endsWith('less'));

// ─── The index ───────────────────────────────────────────────────────────────

interface Sentence { text: string; words: string[]; stems: string[]; weight: number; section: number }
interface Doc { found: Omit<Found, 'score' | 'words'>; group: FoundGroup; names: string[]; sentences: Sentence[]; opening?: string; order: number }
export interface WisdomIndex { docs: Doc[] }

/** Where a sentence stands: what a person notices in the cup says "smoky" better than a history does. */
const weightOf = (key: string) => (/aged/.test(key) ? 1 : /impressions|notice/.test(key) ? 6 : key === 'definition' ? 5 : /aroma|taste|teaser/.test(key) ? 4 : /making|leaf|known-for/.test(key) ? 2 : 0);

const sentencesOf = (text: string, weight: number, section: number): Sentence[] =>
  text.split(/(?<=[.!?][”"’]?)\s+(?=[“"‘\p{Lu}\p{Script=Han}])/u).map(part => part.trim()).filter(Boolean)
    .map(part => { const words = wordsOf(part); return { text: part, words, stems: words.map(stem), weight, section }; });

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (native?: string) => native?.replace(/^"|"$/g, '') || undefined;
const bare = (label: string) => label.replace(/^"|"$/g, '');
/** "Lapsang Souchong (Zhengshan Xiaozhong)" is shown by its first name and found by both. */
const first = (label: string) => bare(label).replace(/\s*\([^)]*\)\s*$/, '');

/** Words found on other pages come after everything with a page of its own. */
const A_WORD = 5000;

const PAGE_GROUP: Record<string, FoundGroup> = {
  tea_type: 'teas', tea_family: 'teas', named_tea: 'teas', cultivar: 'plants', producer: 'makers',
  major_region: 'places', tea_area: 'places',
};

export function buildWisdomIndex(
  pages: readonly SearchPage[],
  claims: readonly Pick<PublicClaim, 'pageId' | 'sectionKey' | 'label' | 'text' | 'terms'>[],
  stories: readonly BushStory[],
  glossary: readonly GlossaryWord[] = [],
): WisdomIndex {
  const byPage = new Map<string, Array<(typeof claims)[number]>>();
  for (const claim of claims) byPage.set(claim.pageId, [...(byPage.get(claim.pageId) ?? []), claim]);
  const labels = new Map(pages.map(page => [page.id, first(page.label)]));
  const docs: Doc[] = [];
  const terms = new Map<string, Doc>();

  stories.forEach((bush, at) => {
    docs.push({
      found: { href: `/wisdom/type/${bush.typeId}?name=${slug(bush.name)}`, at: bush.plant ?? bush.typeId, name: bush.name, chineseName: bush.native, under: labels.get(bush.typeId) },
      group: 'teas', names: [bush.name, bush.native, bush.meaning].filter((name): name is string => Boolean(name)),
      opening: bush.teaser, order: at,
      sentences: [
        ...sentencesOf(bush.teaser ?? '', weightOf('teaser'), 0),
        ...(bush.facts ?? []).flatMap(([label, words]) => sentencesOf(words, /taste|cup|notice/i.test(label) ? 6 : 2, 1)),
        ...sentencesOf(bush.leaf ?? '', weightOf('leaf'), 2),
        ...sentencesOf(bush.story, 0, 3),
      ],
    });
  });

  pages.forEach((page, at) => {
    const href = wisdomPageHref(page.id, page.kind as DraftReferencePage['kind']);
    const said = byPage.get(page.id) ?? [];
    if (!href || !said.length) return;
    const name = first(page.label);
    const label = bare(page.label);
    const native = clean(page.nativeName);
    const group = PAGE_GROUP[page.kind] ?? (nameWordKind(page.id) === 'Mark' && /\d/.test(name) ? 'makers' : 'words');
    docs.push({
      found: { href, at: page.id, name, chineseName: native, under: group === 'teas' ? (page.parentId ? labels.get(page.parentId) : 'Tea family') : undefined },
      group, names: [name, label, native, ...label.split(/[(),]/)].filter((value): value is string => Boolean(value?.trim())),
      opening: sentencesOf((said.find(claim => claim.sectionKey === 'definition') ?? said[0]).text, 0, 0)[0]?.text, order: 1000 + at,
      sentences: said.flatMap((claim, section) => sentencesOf(claim.text, weightOf(claim.sectionKey), section)),
    });
    for (const claim of said) {
      for (const term of claim.terms ?? []) {
        if (terms.has(term.original)) continue;
        const text = `${term.gloss.charAt(0).toUpperCase()}${term.gloss.slice(1)}. A word on the ${name} page.`;
        const doc: Doc = {
          found: { href, at: page.id, name: term.pinyin, chineseName: term.original }, group: 'words',
          names: [term.pinyin, term.original, term.gloss], opening: text, order: A_WORD + terms.size,
          sentences: [],
        };
        terms.set(term.original, doc);
      }
    }
  });
  // A glossary word with a page of its own is that page; the rest open in the glossary.
  glossary.filter(word => !word.wisdomHref).forEach((word, at) => docs.push({
    found: { href: `/wisdom/glossary?term=${word.id}`, name: word.term, chineseName: word.chineseCharacters }, group: 'words',
    names: [word.term, word.chineseCharacters, ...(word.aliases ?? [])].filter((name): name is string => Boolean(name)),
    opening: sentencesOf(word.definition, 0, 0)[0]?.text, order: 3000 + at, sentences: sentencesOf(word.definition, 0, 0),
  }));
  // A word that is itself a page or a bush answers as that, not as a word on another page.
  const own = new Set(docs.flatMap(doc => [doc.found.chineseName, joined(doc.found.name)]));
  docs.push(...[...terms.values()].filter(doc => !own.has(doc.found.chineseName) && !own.has(joined(doc.found.name))));
  return { docs };
}

// ─── Answering ───────────────────────────────────────────────────────────────

const EXACT = 100; const STARTS = 80; const HOLDS = 60; const PHRASE = 40; const SENTENCE = 25; const SECTION = 10;

function nameScore(names: readonly string[], asked: Asked): number {
  let best = 0;
  for (const name of names) {
    const tight = joined(name);
    if (!tight) continue;
    if (tight === asked.tight) return EXACT;
    if (asked.han ? tight.startsWith(asked.tight) : tight.startsWith(asked.tight) && asked.tight.length > 2) best = Math.max(best, STARTS);
    else if (asked.han && tight.includes(asked.tight)) best = Math.max(best, HOLDS);
    else if (!asked.han) {
      const words = wordsOf(name); const stems = words.map(stem);
      if (asked.stems.every((_, i) => words.some((word, w) => answers(asked, i, word, stems[w])))) best = Math.max(best, HOLDS);
    }
  }
  return best;
}

/** How well one sentence says it: the words side by side, or all of them somewhere in it. */
function sentenceScore(sentence: Sentence, asked: Asked): number {
  if (asked.han) return plain(sentence.text).includes(asked.tight) ? PHRASE : 0;
  const { words, stems } = sentence;
  const at = (index: number, w: number) => w < words.length && answers(asked, index, words[w], stems[w]);
  if (!asked.stems.every((_, i) => words.some((_word, w) => at(i, w)))) return 0;
  return words.some((_word, start) => asked.stems.every((_, i) => at(i, start + i))) ? PHRASE : SENTENCE;
}

function light(text: string, asked: Asked): LitText {
  const pieces: LitText = [];
  const add = (part: string, lit: boolean) => {
    if (!part) return;
    const last = pieces[pieces.length - 1];
    if (last && last.lit === lit) last.text += part; else pieces.push({ text: part, lit });
  };
  if (asked.han) {
    text.split(asked.whole).forEach((part, index) => { if (index) add(asked.whole, true); add(part, false); });
    return pieces;
  }
  let from = 0;
  for (const match of text.matchAll(WORD)) {
    const word = plain(match[0]); const root = stem(word);
    const lit = asked.stems.some((_, index) => answers(asked, index, word, root));
    add(text.slice(from, match.index), false); add(match[0], lit);
    from = match.index + match[0].length;
  }
  add(text.slice(from), false);
  return pieces;
}

/** One slip of the hand in a name: a letter changed, missed or doubled (two in a long one). */
function near(a: string, b: string, most: number): boolean {
  if (Math.abs(a.length - b.length) > most) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= most;
}
const slips = (word: string) => (word.length > 7 ? 2 : word.length > 3 ? 1 : 0);

/** Nothing said it: a likely misspelling of a name, or a name that shares one of the words. */
function closest(index: WisdomIndex, asked: Asked): Found[] {
  if (asked.han || asked.tight.length > 40) return [];
  return index.docs.flatMap(doc => {
    if (doc.order >= A_WORD) return [];
    const whole = doc.names.some(name => near(joined(name), asked.tight, slips(asked.tight)) && slips(asked.tight) > 0);
    const words = doc.names.flatMap(wordsOf).filter(word => word.length > 3);
    const shared = whole ? asked.stems.length + 1 : asked.stems.filter(word => word.length > 3 && words.some(other => near(stem(other), word, slips(word)))).length;
    return shared ? [{ ...doc.found, group: doc.group, words: doc.opening ? light(doc.opening, asked) : undefined, score: shared * 10 - doc.order / 10000 }] : [];
  });
}

/** Everything that answers a search, in its groups, the group that names it best first. */
export function searchWisdom(query: string, index: WisdomIndex | null, names: readonly NameHit[], hidden: (hit: Pick<Found, 'href' | 'at'>) => boolean = () => false): FoundIn[] {
  const asked = ask(query);
  if (!asked) return [];
  const found = new Map<string, Found & { group: FoundGroup }>();
  const put = (hit: Found & { group: FoundGroup }, own = true) => {
    if (hidden(hit)) return;
    // A mark with a written page is that page; a word found on a page is not the page.
    const key = own ? hit.href.replace('/wisdom/mark/', '/wisdom/grade/') : `${hit.href}#${hit.name}`;
    const before = found.get(key);
    if (!before) found.set(key, hit);
    else found.set(key, { ...before, ...hit, chineseName: hit.chineseName ?? before.chineseName, under: hit.under ?? before.under, words: hit.words ?? before.words, score: Math.max(before.score, hit.score) });
  };

  names.forEach((hit, order) => {
    const byName = nameScore([hit.name, hit.chineseName].filter((name): name is string => Boolean(name)), asked);
    put({ href: hit.to, at: hit.to.split('/').pop(), name: hit.name, chineseName: hit.chineseName, under: hit.where, group: HOLDING_GROUP[hit.holding] ?? 'words', score: (byName || 15) - order / 1000 });
  });

  for (const doc of index?.docs ?? []) {
    const word = doc.order >= A_WORD;
    const byName = Math.min(nameScore(doc.names, asked), word ? HOLDS : EXACT);
    let best: Sentence | undefined; let bestScore = 0; let count = 0;
    for (const sentence of doc.sentences) {
      const says = sentenceScore(sentence, asked);
      if (!says) continue;
      count += 1;
      const score = says + sentence.weight - Math.min(sentence.text.length, 400) / 80;
      if (score > bestScore) { best = sentence; bestScore = score; }
    }
    if (!best && !byName && !asked.han && asked.stems.length > 1) {
      // The words are near each other, in one section, if not in one sentence.
      const sections = new Map<number, Sentence[]>();
      for (const sentence of doc.sentences) sections.set(sentence.section, [...(sections.get(sentence.section) ?? []), sentence]);
      for (const part of sections.values()) {
        const says = (index_: number) => part.find(sentence => sentence.words.some((word, w) => answers(asked, index_, word, sentence.stems[w])));
        if (asked.stems.every((_, i) => says(i))) { best = says(0); bestScore = SECTION; break; }
      }
    }
    if (!byName && !best) continue;
    const words = byName >= STARTS || word ? doc.opening ?? best?.text : best?.text ?? doc.opening;
    put({ ...doc.found, group: doc.group, words: words ? light(words, asked) : undefined, score: (byName || bestScore + Math.min(count, 5)) - doc.order / 10000 }, !word);
  }
  let all = [...found.values()];
  if (!all.length && index) all = closest(index, asked).filter(hit => !hidden(hit)) as typeof all;

  const groups = GROUP_ORDER.map(group => ({ group, label: FOUND_GROUPS[group], hits: all.filter(hit => hit.group === group).sort((a, b) => b.score - a.score) }))
    .filter(group => group.hits.length > 0);
  // Teas lead unless the words are another thing's own name and no tea's (Fujian, Menghai).
  const named = (group: FoundIn) => (group.hits[0].score >= EXACT - 1 ? 2 : group.hits[0].score >= STARTS - 1 ? 1 : 0);
  return groups.sort((a, b) => named(b) - named(a));
}
