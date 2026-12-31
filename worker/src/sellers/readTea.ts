// A tea as another shop lists it, read into the way Teajia keeps one: a kind, a
// name apart from what the tea is, a year, and sizes that each say what they
// weigh. Nothing is guessed. What the shop does not say comes back empty, and a
// person fills it in.

import { normalizeTeaForm, normalizeTeaType, type TeaForm, type TeaType } from '../../../src/wisdom/vocabulary';
import type { OutsidePack, OutsideTea } from './shopify';

const wordsOf = (text: string) => text.split(/[^\p{L}]+/u).filter(Boolean);

/** The first line of words that names one answer. Two answers in one line is a question, not an answer: 'unsure'. */
function readWord<T>(lines: readonly string[], read: (word: string) => T | null): T | 'unsure' | null {
  for (const line of lines) {
    const parts = wordsOf(line);
    const found = new Set<T>();
    for (let i = 0; i < parts.length; i++) {
      // Two words first: "red tea" and "loose leaf" say more than either half.
      const pair = parts[i + 1] ? read(parts[i] + parts[i + 1]) : null;
      const answer = pair ?? read(parts[i]);
      if (answer !== null) found.add(answer);
      if (pair !== null) i++;
    }
    if (found.size === 1) return [...found][0];
    if (found.size > 1) return 'unsure';
  }
  return null;
}

// A colour alone is no kind of tea: "Red Mark" and "White Lotus" are names. It
// counts beside the word tea, or where a shop files the tea under it.
const COLOURS = /^(green|white|yellow|red|black|dark|raw|leaf|flower|floral|hei)$/i;
const kindInName = (word: string) => COLOURS.test(word) ? null : normalizeTeaType(word.replace(/(?<=^(?:green|white|yellow|red|black|dark))tea$/i, ''));

export type ShelfKind = TeaType | 'Teaware';
const NO_TEA = /\b(gift\s*cards?|mentorship|sessions?|class(es)?|workshops?|coffee|cacao|chocolate bars?|incense sticks?|books?|t-?shirts?)\b/i;
const TEAWARE = /\b(tea\s*pots?|gaiwans?|(tea\s*)?(cups?|bowls?|trays?|scoops?|pitchers?|strainers?|runners?|cloths?|caddy|caddies)|kettles?|(flat top|side handle) pots?|pots?)\b/i;

/** Where it belongs on the shelf, from its name first and then from where the shop files it. Null is for a person to say. */
export function kindOf(tea: Pick<OutsideTea, 'name' | 'filedUnder'>): ShelfKind | null {
  if (NO_TEA.test(tea.name)) return null;
  if (TEAWARE.test(tea.name)) return 'Teaware';
  const named = readWord([tea.name.replace(/\b(green|white|yellow|red|black|dark)\s+tea\b/gi, '$1tea')], word =>
    /^(green|white|yellow|red|black|dark)tea$/i.test(word) ? normalizeTeaType(word.slice(0, -3)) : kindInName(word));
  const kind = named ?? readWord(tea.filedUnder, word => normalizeTeaType(word.replace(/tea$/i, '') || word));
  return kind === 'unsure' ? null : kind;
}

export function formOf(name: string): TeaForm | null {
  const form = readWord([name], word => /^(leaf|nest|disc|ball|pearl)$/i.test(word) ? null : normalizeTeaForm(word));
  return form === 'unsure' ? null : form;
}

/** "The Heart Sutra - 1990s Loose Leaf Shu Puerh" as its own name, what it is, and when. */
export function nameOf(title: string): { given: string | null; product: string; year: string | null } {
  const whole = title.replace(/^[*!\s]*(new|sale|last pieces?)\b[!:*\s-]*/i, '').replace(/^[*!\s]+/, '').replace(/\s+/g, ' ').trim();
  const year = /\b(1[89]\d0['\u2019]?s|(?:19|20)\d\d)\b/.exec(whole)?.[1].replace(/['\u2019]/, '') ?? null;
  const quoted = /^["\u201c]([^"\u201d]+)["\u201d]\s*[-\u2013\u2014:,]?\s*(.+)$/.exec(whole);
  if (quoted) return { given: quoted[1].trim(), product: quoted[2].trim(), year };
  const [first, ...rest] = whole.split(/\s+[-\u2013\u2014]\s+/);
  const isOwnName = rest.length > 0 && !/\d{4}/.test(first) && kindOf({ name: first, filedUnder: [] }) === null;
  return isOwnName ? { given: first.trim(), product: rest.join(', ').trim(), year } : { given: null, product: whole, year };
}

/**
 * What a size weighs, read only from words that say so. The shop's own
 * shipping weight counts the tin and the box, so it is never used. Of a range,
 * "80-85g", the lower end, so a pack is never said to hold more than it may.
 */
export function gramsIn(...texts: Array<string | null | undefined>): number | null {
  for (const text of texts) {
    const match = /(\d+(?:[.,]\d+)?)\s*(?:[-\u2013]\s*\d+(?:[.,]\d+)?\s*)?(kg|kilograms?|g|gr|grams?|oz|ounces?|lbs?|pounds?)\b/i.exec(text ?? '');
    if (!match) continue;
    const amount = Number(match[1].replace(',', '.'));
    const unit = match[2].toLowerCase();
    const each = unit.startsWith('k') ? 1000 : unit.startsWith('g') ? 1 : unit.startsWith('o') ? 28.3495 : 453.592;
    const grams = Math.round(amount * each);
    if (grams > 0) return grams;
  }
  return null;
}

const PIECE = '(?:cakes?|bricks?|bings?|beengs?|tuos?|tuochas?|melons?|pieces?)';
const EACH_OF_MANY = /\beach\b/i;

function partOf(label: string): number | null {
  const fraction = /\b1\s*\/\s*(2|3|4|8)\b/.exec(label);
  if (fraction) return 1 / Number(fraction[1]);
  if (/\bhalf\b/i.test(label)) return 1 / 2;
  if (/\bquarter\b/i.test(label)) return 1 / 4;
  if (/\beighth\b/i.test(label)) return 1 / 8;
  const many = new RegExp(`\\b(\\d+)\\s*${PIECE}`, 'i').exec(label);
  if (many) return Number(many[1]);
  return new RegExp(`\\b(whole|full)\\b|^\\W*(?:\\d+\\s*g(?:rams?)?\\s*)?${PIECE}\\b`, 'i').test(label) ? 1 : null;
}

/**
 * Give every size its weight. A shop that sells "1/4 cake" and "Full 350g
 * cake" has said what the quarter weighs, and "1 tong (7 cakes)" too. What it
 * did not say, the seller does (`said`): what a whole piece weighs, or for a
 * set sold as "25g each", how many teas are in it.
 */
export function weighPacks(packs: readonly OutsidePack[], title: string, description: string, said: number | null): OutsidePack[] {
  const read = packs.map(pack => {
    const total = /(\d+\s*g(?:rams?)?)\s+total\b/i.exec(pack.label)?.[1];
    const times = /\b[x\u00d7]\s*(\d+)(?!\s*(?:g|\d))/i.exec(pack.label) ?? /\b(\d+)\s*[x\u00d7]\s*\d+\s*g/i.exec(pack.label);
    if (!total && EACH_OF_MANY.test(pack.label)) {
      const each = gramsIn(pack.label);
      return { pack, part: null, grams: each && said ? each * said : null };
    }
    const grams = gramsIn(total ?? pack.label);
    return { pack, part: partOf(pack.label), grams: grams && times && !total ? grams * Number(times[1]) : grams };
  });
  const about = `${title}. ${description}`;
  const pieceInWords = new RegExp(`(\\d+(?:\\.\\d+)?\\s*(?:[-\\u2013]\\s*\\d+\\s*)?(?:g|gr|grams?))\\s*(?:whole |full |tea )?${PIECE.replace('pieces?|', '')}\\b`, 'i').exec(about)?.[1];
  const sibling = read.find(size => size.part === 1 && size.grams) ?? read.find(size => size.part && size.grams);
  const whole = said ?? (sibling ? sibling.grams! / sibling.part! : gramsIn(pieceInWords));
  return read.map(({ pack, part, grams }) => ({
    ...pack,
    grams: grams ?? (part && whole ? Math.round(part * whole) : packs.length === 1 && !EACH_OF_MANY.test(pack.label) ? gramsIn(title, description) : null),
  }));
}

/** A size in the seller's words, without a price or a discount, which the price beside it already shows. */
export const labelOf = (label: string): string => /^[\s$\d.,/]*\$[\s$\d.,/]*$/.test(label) ? ''
  : label.replace(/\s*[([]?\s*save\s+\d+\s*%\s*[)\]]?/gi, '').replace(/\s*[-(]?\s*\$?\.\d+\s*\/\s*g\)?/gi, '').replace(/\s+/g, ' ').trim();

// What a tea does for the body is a claim Teajia does not make. How it feels to
// drink is not one, so "calming" and "warming" stay.
const HEALTH = /\b(heal(s|ed|ing)?|health\w*|cur(e|es|ed|ing)|detox\w*|digest\w*|immun\w*|cholesterol|blood|weight[\s-]loss|metaboli\w*|anti-?\s?(oxidant\w*|inflammat\w*|aging|ageing|cancer|bacterial|viral)|inflammat\w*|cancer|diseases?|illness\w*|anxiety|depression|insomnia|headaches?|hangovers?|medicinal\s+(propert|benefit|effect|value)\w*)\b/i;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** A shop's description as plain paragraphs. */
export const plainText = (html: string): string => html
  .replace(/<(script|style)\b[^]*?<\/\1>/gi, '').replace(/\s+/g, ' ')
  .replace(/<li\b[^>]*>/gi, '\n- ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|ul|ol|tr)>/gi, '\n\n').replace(/<[^>]+>/g, '')
  .replace(/&(#x?[\da-f]+|[a-z]+);/gi, (all, code: string) => code[0] !== '#' ? ENTITIES[code.toLowerCase()] ?? all
    : String.fromCodePoint(Number(code[1].toLowerCase() === 'x' ? `0${code.slice(1)}` : code.slice(1)) || 32))
  .split('\n').map(line => line.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n(?=- )\n*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// "(Presale: arrives early November)" is a notice for one week, not words about the tea.
const NOTICE = /\s*\((?:pre-?\s?(?:sale|order)|arriv(?:es|ing)|ships)\b[^)]*\)\s*/gi;

/** The seller's words, with every sentence about health set aside for a person to read. */
export function setHealthAside(text: string): { words: string; health: string[] } {
  const health: string[] = [];
  const words = text.replace(NOTICE, ' ').split(/\n{2,}/).map(paragraph =>
    (paragraph.match(/[^.!?]+[.!?]*["\u201d)]*\s*/g) ?? []).filter(sentence => {
      if (!HEALTH.test(sentence)) return true;
      health.push(sentence.trim());
      return false;
    }).join('').trim()).filter(Boolean).join('\n\n');
  return { words, health };
}
