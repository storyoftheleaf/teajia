// The words in a tea's name that nothing in the Wisdom Base explains.
//
// A name like "Menghai Pre-Qingming Tender-Bud Palace Tea" is mostly words that
// set the tea apart: where it grew, when it was picked, what leaf went in, its
// grade. Each one should be explained to the reader. The needs check
// (wisdomNeeds.ts) reports every word left over here as a page to research, so
// a word the base does not know yet is never silently skipped.
//
// Read-only and pure. A word counts as explained when it is part of something
// the base already names: a type or form, a place, a mark or grade, a producer,
// a named tea, a cultivar, a way of making, a Wisdom page's own label, or a
// name the maker gave this one lot (lotNames.ts).
import { normalizedWords } from './catalogue';
import { lotNameWords } from './lotNames';
import type { WisdomPageRef } from './teaMatching';
import { CULTIVARS } from '../cultivars';
import { MARKS, PRODUCERS, STYLES, aliasesOf } from '../producers';
import { NAMED_TEAS } from '../namedTeas';
import { REGIONS } from '../regions';
import { TEA_PROCESSES, normalizeTeaForm, normalizeTeaType } from '../vocabulary';

/**
 * Words that say nothing a reader needs explained: the word tea, plain form
 * and age words, and the spellings of pu'er. Kept short on purpose; a word
 * that does set a tea apart belongs in the base, not here.
 */
const PLAIN_WORDS = new Set([
  'tea', 'cha', 'the', 'of', 'and', 'a', 'an', 'with', 'from',
  'puer', 'puerh', 'pu', 'er', 'erh', 'pu er', 'pu erh',
  'ripe', 'raw', 'aged', 'old', 'year', 'years', 'vintage', 's',
  'cake', 'cakes', 'brick', 'bricks', 'tuo', 'bing', 'loose', 'leaf', 'box',
  'small', 'large', 'big', 'mini', 'grade',
]);

/** "Wuliang Mountain" is also written Wuliangshan. */
const MOUNTAIN_WORDS = ['mountain', 'mount', 'shan'];

interface Aliased { name: string; chineseName?: string; altNames?: readonly string[] }

/**
 * The ways one alias can appear in a name: as written, each part of
 * "Lapsang Souchong (Zhengshan Xiaozhong)", without its plain words
 * ("Palace Grade" is also "Palace"), and a mountain as one word ("Wuliangshan").
 */
function variants(alias: string): string[] {
  const out: string[] = [];
  for (const part of alias.split(/[()]/)) {
    const phrase = normalizedWords(part);
    if (!phrase) continue;
    const words = phrase.split(' ');
    out.push(phrase, words.filter(word => !PLAIN_WORDS.has(word)).join(' '));
    const last = words[words.length - 1];
    if (words.length > 1 && MOUNTAIN_WORDS.includes(last)) {
      const stem = words.slice(0, -1).join(' ');
      out.push(stem, ...MOUNTAIN_WORDS.map(word => `${stem} ${word}`), `${stem.replace(/ /g, '')}shan`);
    }
  }
  return out;
}

/** Every alias the base knows, normalised, longest first, so "Da Hong Pao" goes before "Hong". */
function knownPhrases(pages: readonly WisdomPageRef[]): string[] {
  const lists: Aliased[][] = [
    MARKS, PRODUCERS, STYLES, NAMED_TEAS, CULTIVARS,
    TEA_PROCESSES.map(process => ({ name: process.name, altNames: process.altNames })),
    REGIONS.map(region => ({ name: region.name })),
    pages.map(page => ({ name: page.label, chineseName: page.nativeName })),
  ];
  return [...new Set(lists.flat().flatMap(aliasesOf).flatMap(variants).filter(phrase => /[a-z]/.test(phrase)))]
    .sort((left, right) => right.length - left.length);
}

let cache: { pages: readonly WisdomPageRef[]; phrases: string[]; compact: Set<string> } | undefined;

/**
 * The words of the English product name that the Wisdom Base does not explain,
 * as written in the name ("Pre-Qingming", "Tender-Bud"), each once.
 */
export function unexplainedNameWords(
  product: { id?: string | null; product_name?: string | null; origin_region?: string | null; origin_country?: string | null },
  pages: readonly WisdomPageRef[],
): string[] {
  const name = product.product_name?.trim();
  if (!name) return [];
  if (cache?.pages !== pages) {
    const known = knownPhrases(pages);
    cache = { pages, phrases: known, compact: new Set(known.map(phrase => phrase.replace(/ /g, ''))) };
  }
  const origin = [product.origin_region, product.origin_country].filter(Boolean).join(' ');
  const phrases = [...normalizedWords(origin).split(' ').filter(word => word.length > 2), ...cache.phrases];

  // Blank out every known phrase at word boundaries, then read what is left.
  let rest = ` ${normalizedWords(name)} `;
  for (const phrase of phrases) {
    if (rest.includes(` ${phrase} `)) rest = rest.split(` ${phrase} `).join('  ');
  }
  const ownNames = lotNameWords(product.id);
  const leftover = new Set(rest.split(' ').filter(word => word && !/^\d/.test(word) && !ownNames.has(word)
    && !PLAIN_WORDS.has(word) && !cache!.compact.has(word) && !normalizeTeaType(word) && !normalizeTeaForm(word)));
  if (!leftover.size) return [];

  // Report the words as the name writes them, keeping a hyphenated word whole.
  const written = name.split(/[\s,()/]+/).filter(Boolean);
  const found: string[] = [];
  for (const token of written) {
    const parts = normalizedWords(token).split(' ').filter(Boolean);
    if (parts.some(part => leftover.has(part)) && !found.includes(token)) found.push(token);
  }
  return found;
}
