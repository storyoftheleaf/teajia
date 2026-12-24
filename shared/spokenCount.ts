/**
 * Reads a shelf count the way a person says it: "two hundred and thirty
 * grams", "three cakes of 357 grams", "250 and 180 grams", "230 in the shop
 * and 140 at the house", "none left". Pure. It only proposes a number: the
 * person sees what was understood and saves it, or types it instead.
 */

export interface SpokenAmount { placeId: string | null; amount: number }
export type SpokenCount =
  /** `talk`: more was said than the count, so the words are worth keeping as a note. */
  | { ok: true; amounts: SpokenAmount[]; talk: boolean }
  | { ok: false; reason: string; talk: boolean };

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const GRAMS = new Set(['g', 'gr', 'gram', 'grams', 'gramme', 'grammes']);
const KILOS = new Set(['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms']);
const PACKS = new Set(['cake', 'cakes', 'bag', 'bags', 'box', 'boxes', 'tin', 'tins', 'can', 'cans', 'brick', 'bricks', 'tuo', 'tuos', 'packet', 'packets', 'pack', 'packs', 'jar', 'jars', 'basket', 'baskets']);
const PIECES = new Set(['piece', 'pieces', 'unit', 'units', 'cup', 'cups', 'pot', 'pots', 'teapot', 'teapots', 'bowl', 'bowls', 'set', 'sets', 'gaiwan', 'gaiwans', 'of', 'them', ...PACKS]);
const TIMES = new Set(['of', 'at', 'x', '×', 'times', 'by']);
const NONE = /\b(none|nothing|empty|all gone|sold out|finished|no more)\b/;
/** What comes after a correction is what was meant: "230, no wait, 240 grams". */
const CORRECTION = /\b(?:no wait|wait|sorry|actually|i mean|make that|correction)\b/g;
/** A correction only counts when a number follows it: "sorry, the light is bad" corrects nothing. */
const CORRECTED = /^[\s,.:;!-]*(?:(?:its|it is|it's|theres|there is|there's|thats|that's|make it)\s+)?(?:\d|(?:zero|one(?! (?:more|thing|moment|second|of)\b)|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|half|none|nothing|a hundred|a thousand|a kilo)\b)/i;
/** Words that make a number something other than what is there now. */
const TAKEN = /\b(?:drank|drunk|gave|took|minus|less than|used(?! to\b)|sold(?! out\b))\b/;
const FILLER = new Set(('a an the and is are was it its this that there theres here ive got i have has we of at in on and to so ok okay um uh about left total all exactly just only now '
  + 'one ones each plus with my right well yes yeah grams tea teas weighs weight amount stock count shelf more another next then').split(' '));

type Token = { word: string; value?: number };

/** Number words and digits become values; everything else stays a word. */
function tokens(text: string): Token[] {
  const words = text.toLowerCase().replace(/[’']/g, '').replace(/(\d),(\d{1,2})(?=\s*(?:kg|kilo))/g, '$1.$2').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/(\d)(?=[a-z×])/g, '$1 ').replace(/\+/g, ' plus ')
    .replace(/-/g, ' ').replace(/[^\p{L}\p{N}.×\s]/gu, ' ').replace(/\.(?!\d)/g, ' ').split(/\s+/).filter(Boolean);
  const out: Token[] = [];
  // "one and a half", "one point five": the fraction belongs to the number before it.
  const push = (word: string, value: number, at: number): number => {
    let j = at;
    const digit = words[j + 1] in ONES && ONES[words[j + 1]] < 10 ? String(ONES[words[j + 1]]) : /^\d+$/.test(words[j + 1] ?? '') ? words[j + 1] : null;
    if (words[j] === 'point' && digit !== null && Number.isInteger(value)) { value = Number(`${value}.${digit}`); j += 2; }
    else if (words[j] === 'and' && words[j + 1] === 'a' && words[j + 2] === 'half') { value += 0.5; j += 3; }
    else if (words[j] === 'and' && words[j + 1] === 'half') { value += 0.5; j += 2; }
    out.push({ word, value });
    return j;
  };
  for (let i = 0; i < words.length;) {
    if (/^\d*\.?\d+$/.test(words[i])) { i = push(words[i], Number(words[i]), i + 1); continue; }
    if (words[i] === 'point' && words[i + 1] in ONES && ONES[words[i + 1]] < 10) { out.push({ word: 'point', value: ONES[words[i + 1]] / 10 }); i += 2; continue; }
    if (words[i] === 'a' && KILOS.has(words[i + 1])) { out.push({ word: 'a', value: 1 }); i += 1; continue; }
    if (words[i] === 'half' && (KILOS.has(words[i + 1]) || (words[i + 1] === 'a' && KILOS.has(words[i + 2])))) {
      out.push({ word: 'half', value: 0.5 }); i += words[i + 1] === 'a' ? 2 : 1; continue;
    }
    let j = i; let whole = 0; let part = 0; let seen = false; let last: 'one' | 'ten' | 'scale' | null = null;
    while (j < words.length) {
      const word = words[j];
      if (word in ONES) {
        if (last === 'one' || (last === 'ten' && ONES[word] > 9)) break;
        part += ONES[word]; last = 'one';
      } else if (word in TENS) {
        // "two thirty" is two hundred and thirty.
        if (last === 'one' && part > 0 && part < 10) part *= 100; else if (last === 'one' || last === 'ten') break;
        part += TENS[word]; last = 'ten';
      } else if (word === 'hundred' && (seen || words[j - 1] === 'a')) { part = (part || 1) * 100; last = 'scale'; }
      else if (word === 'thousand' && (seen || words[j - 1] === 'a')) { whole += (part || 1) * 1000; part = 0; last = 'scale'; }
      else if (word === 'a' && !seen && (words[j + 1] === 'hundred' || words[j + 1] === 'thousand')) { j += 1; continue; }
      else if (word === 'and' && last === 'scale' && (words[j + 1] in ONES || words[j + 1] in TENS)) { j += 1; continue; }
      else break;
      seen = true; j += 1;
    }
    if (seen) i = push(words.slice(i, j).join(' '), whole + part, j);
    else { out.push({ word: words[i] }); i += 1; }
  }
  return out;
}

/** The words a place answers to: "Adrian's house" is house, home. */
function placeWords(name: string): string[] {
  const words = name.toLowerCase().replace(/[’']s\b/g, '').split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2 && word !== 'the');
  const main = words[words.length - 1];
  return main === 'house' ? ['house', 'home'] : main ? [main] : [];
}

const tidy = (n: number) => Math.round(n * 1000) / 1000;

export function readSpokenCount(text: string, unit: 'g' | 'unit', places: ReadonlyArray<{ id: string; name: string }> = []): SpokenCount {
  const said = text.trim();
  const corrected = [...said.toLowerCase().matchAll(CORRECTION)].pop();
  const after = corrected ? said.slice(corrected.index! + corrected[0].length) : said;
  const list = tokens(CORRECTED.test(after) ? after : said);
  const placeOf = new Map(places.flatMap(place => placeWords(place.name).map(word => [word, place.id] as const)));
  // "None in the shop": beside a place, none is that place's amount.
  const beside = (at: number, step: 1 | -1) => {
    let k = at + step;
    while (list[k] && list[k].value === undefined && FILLER.has(list[k].word)) k += step;
    return placeOf.has(list[k]?.word ?? '');
  };
  list.forEach((token, at) => { if (['none', 'nothing', 'empty'].includes(token.word) && (beside(at, 1) || beside(at, -1))) token.value = 0; });
  const spare = list.filter(token => token.value === undefined && !FILLER.has(token.word) && !GRAMS.has(token.word) && !KILOS.has(token.word)
    && !PIECES.has(token.word) && !placeOf.has(token.word)).length;
  const talk = spare >= 4;

  // Every number that is an amount, where it stands in what was said.
  type Found = { at: number; amount: number; measured: boolean; joined: boolean };
  const found: Found[] = [];
  let unweighed = false; // "two cakes and 120 grams": what the cakes weigh was never said
  for (let i = 0; i < list.length; i += 1) {
    const value = list[i].value;
    if (value === undefined) continue;
    const next = list[i + 1]?.word ?? '';
    // "This one is 230": a pointer, not a number.
    if (list[i].word === 'one' && ['this', 'that', 'other', 'next', 'last', 'the', 'which'].includes(list[i - 1]?.word ?? '')) continue;
    const joined = ['and', 'plus'].includes(list[i - 1]?.word ?? '');
    if (['none', 'nothing', 'empty'].includes(list[i].word)) { found.push({ at: i, amount: 0, measured: true, joined }); continue; }
    if (unit === 'g') {
      // "250 g x 3", "357 grams times 3": the weight first, then how many.
      const weighed = GRAMS.has(next) || KILOS.has(next);
      const sign = i + (weighed ? 2 : 1);
      const many = list[sign + 1]?.value;
      if ((weighed || value > 200) && ['x', '×', 'times'].includes(list[sign]?.word ?? '') && many !== undefined && Number.isInteger(many) && many > 0 && many <= 200) {
        found.push({ at: i, amount: tidy(value * many * (KILOS.has(next) ? 1000 : 1)), measured: weighed, joined });
        i = sign + 1; continue;
      }
      // "3 cakes of 357 grams", "2 x 250": as many packs, each that heavy.
      let j = i + 1;
      if (PACKS.has(list[j]?.word)) j += 1;
      const packs = j;
      while (TIMES.has(list[j]?.word) || list[j]?.word === 'each') j += 1;
      const linked = j > packs && (packs > i + 1 || list[j - 1].word !== 'at') || (packs > i + 1 && list[j + 2]?.word === 'each');
      const each = list[j]?.value;
      const heavy = list[j + 1]?.word ?? '';
      if (linked && each !== undefined && Number.isInteger(value) && value > 0 && value <= 200 && !PACKS.has(heavy)) {
        found.push({ at: i, amount: tidy(value * each * (KILOS.has(heavy) ? 1000 : 1)), measured: GRAMS.has(heavy) || KILOS.has(heavy), joined });
        i = j; continue;
      }
      if (KILOS.has(next)) {
        // "one kilo two hundred" is 1,200 g.
        const joining = list[i + 2]?.word === 'and';
        const half = joining && (list[i + 3]?.word === 'half' || (list[i + 3]?.word === 'a' && list[i + 4]?.word === 'half'));
        const k = i + (joining ? 3 : 2);
        const rest = list[k]?.value;
        const more = rest !== undefined && rest >= 10 && rest < 1000 && !KILOS.has(list[k + 1]?.word ?? '') && !placeOf.has(list[k + 1]?.word ?? '') && (!joining || GRAMS.has(list[k + 1]?.word ?? '')) ? rest : 0;
        found.push({ at: i, amount: tidy(value * 1000 + (half ? 500 : more)), measured: true, joined });
        if (half) i += list[i + 3].word === 'half' ? 3 : 4; else if (more) i = k;
        continue;
      }
      if (PACKS.has(next)) { if (value > 1 && value <= 200) unweighed = true; continue; } // "two bags" alone says nothing about weight
      found.push({ at: i, amount: value, measured: GRAMS.has(next), joined });
    } else found.push({ at: i, amount: value, measured: PIECES.has(next), joined });
  }

  // Once a unit is said, a bare number is a year or a code, unless it is joined on: "250 and 180 grams".
  const anyMeasured = found.some(one => one.measured);
  const leadsToMeasured = (index: number): boolean => !!found[index + 1]?.joined && (found[index + 1].measured || leadsToMeasured(index + 1));
  const counts = found.filter((one, index) => !anyMeasured || one.measured || one.joined || leadsToMeasured(index)
    || placeOf.has(list.slice(one.at + 1).find(token => token.value === undefined && !FILLER.has(token.word))?.word ?? ''));

  if (counts.length === 0) {
    if (NONE.test(said.toLowerCase())) return { ok: true, amounts: [{ placeId: null, amount: 0 }], talk };
    return { ok: false, reason: unit === 'g' ? 'No weight heard. Say it again, or type the grams.' : 'No number heard. Say it again, or type how many.', talk };
  }
  if (unit === 'unit' && counts.some(one => !Number.isInteger(one.amount))) return { ok: false, reason: 'Pieces are counted in whole numbers.', talk };
  const again = unit === 'g' ? 'Say only what is there now, or type the grams.' : 'Say only what is there now, or type how many.';
  if (unweighed) return { ok: false, reason: 'How much does each one weigh? Say it again, or type the grams.', talk };
  const range = list.some((token, at) => token.word === 'between'
    || (token.value !== undefined && ['to', 'or'].includes(list[at + 1]?.word ?? '') && list[at + 2]?.value !== undefined));
  if (range || TAKEN.test(said.toLowerCase().replace(/[’']/g, ''))) return { ok: false, reason: again, talk };

  // A place takes the amounts said just before it, or just after when places are said first.
  const mentions = list.flatMap((token, at) => (placeOf.has(token.word) ? [{ at, id: placeOf.get(token.word)! }] : []));
  const placeFirst = mentions.length > 0 && mentions[0].at < counts[0].at;
  const totals = new Map<string | null, number>();
  const hits = new Map<string | null, number>();
  for (const one of counts) {
    const mention = placeFirst ? [...mentions].reverse().find(place => place.at < one.at) : mentions.find(place => place.at > one.at);
    const id = mention?.id ?? null;
    totals.set(id, tidy((totals.get(id) ?? 0) + one.amount));
    hits.set(id, (hits.get(id) ?? 0) + 1);
  }
  // Two numbers for one place with nothing joining them could be anything, a repeat included: ask, never add.
  if (counts.some((one, index) => index > 0 && !one.joined) && [...hits.values()].some(count => count > 1)) {
    return { ok: false, reason: 'Two numbers heard. Say it again, or type the amount.', talk };
  }
  return { ok: true, amounts: [...totals].map(([placeId, amount]) => ({ placeId, amount })), talk };
}
