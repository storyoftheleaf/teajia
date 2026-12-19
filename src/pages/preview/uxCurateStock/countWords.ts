// How the preview reads a count the way Adrian says it: "1485", "1000+485",
// "140 house" (the rest stays at The shop), "140 house rest shop", "0".
// Pure, so the tea sheet (version 1) and Count mode (version 2) read the same
// words the same way. In the real build this would sit in shared/ beside
// stockSplit.ts, read by the site and by count_stock.
import { PLACES } from './fixtures';

export const SHOP = PLACES[0].name;
export const HOUSE = PLACES[1].name;

export type CountResult =
  | { ok: true; total: number; shop: number; house: number; summary: string }
  | { ok: false; reason: string };

const PLACE_WORDS: Record<string, 'shop' | 'house'> = Object.fromEntries(
  PLACES.flatMap((place, index) => place.words.map(word => [word, index === 0 ? 'shop' : 'house'] as const)),
);
const FILLER = new Set(['g', 'gram', 'grams', 'at', 'in', 'the', 'is', 'and', 'to', 'of', 'total', 'all']);

function sum(expr: string): number | null {
  if (!/^\d+(?:\.\d+)?(?:\+\d+(?:\.\d+)?)*$/.test(expr)) return null;
  return expr.split('+').reduce((n, part) => n + Number(part), 0);
}

const g = (n: number) => n.toLocaleString('en-US');

/** Reads one count. `current` is what each place holds now, for "140 house" with the total kept. */
export function readCount(text: string, current: { shop: number; house: number }): CountResult {
  const cleaned = text.toLowerCase()
    .replace(/\bplus\b/g, '+')
    .replace(/\s*\+\s*/g, '+')
    .replace(/(\d)\s*(?:g|grams?)\b/g, '$1')
    .replace(/[,;]/g, ' ')
    .trim();
  if (!cleaned) return { ok: false, reason: 'Type what is there, like 1485.' };
  const tokens = cleaned.split(/\s+/).filter(t => !FILLER.has(t));
  let total: number | null = null;
  let shop: number | null = null;
  let house: number | null = null;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === 'rest') {
      if (PLACE_WORDS[tokens[i + 1] ?? '']) { i += 1; continue; }
      return { ok: false, reason: 'Say where the rest is, like rest shop.' };
    }
    if (PLACE_WORDS[token]) return { ok: false, reason: 'Put the grams before the place, like 140 house.' };
    const n = sum(token);
    if (n == null) return { ok: false, reason: `Not a number: ${token}` };
    const place = PLACE_WORDS[tokens[i + 1] ?? ''];
    if (place) {
      if (place === 'shop') shop = n; else house = n;
      i += 1;
    } else if (total == null) total = n;
    else return { ok: false, reason: 'Two totals. Join them with +, like 1000+485.' };
  }
  const currentTotal = current.shop + current.house;
  let split = false;
  if (shop != null && house != null) {
    const both = shop + house;
    if (total != null && total !== both) return { ok: false, reason: `${g(shop)} and ${g(house)} make ${g(both)}, not ${g(total)}.` };
    total = both;
    split = true;
  } else if (house != null || shop != null) {
    const named = (house ?? shop)!;
    const whole = total ?? currentTotal;
    if (named > whole) return { ok: false, reason: `More than the ${g(whole)} g in all. Give the total too.` };
    if (house != null) shop = whole - named; else house = whole - named;
    total = whole;
    split = true;
  } else if (total != null) {
    // A bare total: the house keeps what it had, the rest is at the shop.
    house = Math.min(current.house, total);
    shop = total - house;
  } else {
    return { ok: false, reason: 'Type what is there, like 1485.' };
  }
  const summary = split
    ? `${g(house!)} at ${HOUSE}, ${g(shop!)} at ${SHOP}`
    : `${g(total)} g`;
  return { ok: true, total, shop: shop!, house: house!, summary };
}
