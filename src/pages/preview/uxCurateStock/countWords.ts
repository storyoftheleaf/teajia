// How the preview reads a count the way Adrian says it: "1485", "1000+485",
// "140 house" (the rest goes to The shop), "140 house rest shop", "0".
// Pure, so every version reads the same words the same way.
import { canonicalCurrency } from '../../../lib/currency';
import type { PreviewTea } from './fixtures';

export const SHOP = 'The shop';
export const HOUSE = "Adrian's house";

export type CountResult =
  | { ok: true; total: number; shop: number; house: number; summary: string }
  | { ok: false; reason: string };

const PLACE_WORDS: Record<string, 'shop' | 'house'> = {
  house: 'house', home: 'house', "adrian's": 'house', adrians: 'house',
  shop: 'shop', store: 'shop',
};
const FILLER = new Set(['g', 'gram', 'grams', 'at', 'in', 'the', 'is', 'and', 'to', 'of', 'total', 'all']);

function sum(expr: string): number | null {
  if (!/^\d+(?:\.\d+)?(?:\+\d+(?:\.\d+)?)*$/.test(expr)) return null;
  return expr.split('+').reduce((n, part) => n + Number(part), 0);
}

const g = (n: number) => n.toLocaleString('en-US');

/** Reads one count. `current` is what the shelf holds now, for "140 house" with the total kept. */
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
  let summed = false;
  let onePlace: 'shop' | 'house' | null = null;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === 'rest') {
      const place = PLACE_WORDS[tokens[i + 1] ?? ''];
      if (place) { i += 1; continue; }
      return { ok: false, reason: 'Say where the rest is, like "rest shop".' };
    }
    if (PLACE_WORDS[token]) return { ok: false, reason: 'Put the grams before the place, like 140 house.' };
    const n = sum(token);
    if (n == null) return { ok: false, reason: `"${token}" is not a number I can read.` };
    if (token.includes('+')) summed = true;
    const place = PLACE_WORDS[tokens[i + 1] ?? ''];
    if (place) {
      if (place === 'shop') shop = n; else house = n;
      i += 1;
    } else if (total == null) total = n;
    else return { ok: false, reason: 'Two totals. Join them with +, like 1000+485.' };
  }
  const currentTotal = current.shop + current.house;
  if (shop != null && house != null) {
    const both = shop + house;
    if (total != null && total !== both) return { ok: false, reason: `${g(shop)} and ${g(house)} make ${g(both)}, not ${g(total)}.` };
    total = both;
  } else if (house != null || shop != null) {
    onePlace = house != null ? 'house' : 'shop';
    const named = (house ?? shop)!;
    const whole = total ?? currentTotal;
    if (named > whole) return { ok: false, reason: `That is more than the ${g(whole)} g in all. Give the total too, like ${g(named + (total == null ? currentTotal : 0))} ${g(named)} ${house != null ? 'house' : 'shop'}.` };
    if (house != null) { shop = whole - named; } else { house = whole - named; }
    total = whole;
  } else if (total != null) {
    // A bare total: the house keeps what it had, the rest is at the shop.
    house = Math.min(current.house, total);
    shop = total - house;
  } else {
    return { ok: false, reason: 'Type what is there, like 1485.' };
  }
  let summary: string;
  if (total === 0) summary = 'None left, 0 g';
  else if (onePlace === 'house') summary = `${g(house!)} at ${HOUSE}, rest at ${SHOP} (${g(shop!)}), ${g(total)} g in all`;
  else if (onePlace === 'shop') summary = `${g(shop!)} at ${SHOP}, rest at ${HOUSE} (${g(house!)}), ${g(total)} g in all`;
  else {
    const placed = house! > 0 ? `${g(house!)} at ${HOUSE}, ${g(shop!)} at ${SHOP}` : `all at ${SHOP}`;
    summary = `${summed ? '= ' : ''}${g(total)} g, ${placed}`;
  }
  return { ok: true, total, shop: shop!, house: house!, summary };
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Finds a tea by its T code, its name or the name Adrian gives it. */
export function teaMatches(tea: PreviewTea, query: string): boolean {
  const q = norm(query);
  if (!q) return true;
  const hay = [tea.code, tea.product.productName, tea.nickname ?? '', tea.product.vendor ?? '', tea.supplier].map(norm);
  return hay.some(h => h.includes(q)) || q.split(' ').every(word => hay.some(h => h.includes(word)));
}

export type LineMatch = { kind: 'tea'; code: string; how: 'code' | 'name' | 'nickname' } | { kind: 'new'; name: string };

export interface ReadLine {
  text: string;
  match: LineMatch | null;
  /** What follows the tea: the count words. */
  countText: string;
  grams?: number;
  cost?: number;
  currency?: string;
}

/** One line of the "count or add" box: which tea, then what to do with it. */
export function readLine(text: string, teas: readonly PreviewTea[], accountCurrency: string): ReadLine {
  const raw = text.trim();
  const newMatch = /^(?:new|add)\s*:?\s*(.+)$/i.exec(raw);
  if (newMatch) return readNewTea(newMatch[1], raw, accountCurrency);
  const code = /\b(V\d+T\d+)\b/i.exec(raw);
  if (code) {
    const tea = teas.find(t => t.code.toLowerCase() === code[1].toLowerCase());
    const countText = (raw.slice(0, code.index) + raw.slice(code.index + code[0].length)).trim();
    if (tea) return { text: raw, match: { kind: 'tea', code: tea.code, how: 'code' }, countText };
    return { text: raw, match: null, countText };
  }
  const lower = raw.toLowerCase();
  let best: { tea: PreviewTea; how: 'name' | 'nickname'; at: number; len: number } | null = null;
  for (const tea of teas) {
    for (const [word, how] of [[tea.product.productName, 'name'], [tea.nickname ?? '', 'nickname']] as const) {
      const w = word.toLowerCase();
      if (!w) continue;
      const at = lower.indexOf(w);
      if (at >= 0 && (!best || w.length > best.len)) best = { tea, how, at, len: w.length };
    }
  }
  if (best) {
    const countText = (raw.slice(0, best.at) + raw.slice(best.at + best.len)).trim();
    return { text: raw, match: { kind: 'tea', code: best.tea.code, how: best.how }, countText };
  }
  // No tea of that name: it is a new one, with whatever grams and cost were said.
  return readNewTea(raw, raw, accountCurrency);
}

function readNewTea(body: string, raw: string, accountCurrency: string): ReadLine {
  let rest = body;
  let cost: number | undefined;
  let currency: string | undefined;
  const costWords = /\bcost\s*(\d+(?:\.\d+)?)\s*([a-z¥$]+)?/i.exec(rest);
  if (costWords) {
    cost = Number(costWords[1]);
    currency = costWords[2] ? canonicalCurrency(costWords[2]) ?? undefined : undefined;
    rest = rest.replace(costWords[0], ' ');
  }
  let grams: number | undefined;
  const gramWords = /(\d+(?:\.\d+)?)\s*(?:g|grams?)?\b/i.exec(rest);
  if (gramWords) {
    grams = Number(gramWords[1]);
    rest = rest.replace(gramWords[0], ' ');
  }
  const name = rest.replace(/\s+/g, ' ').replace(/^[\s:,-]+|[\s:,-]+$/g, '').trim();
  return {
    text: raw,
    match: name ? { kind: 'new', name } : null,
    countText: '',
    grams,
    cost,
    currency: currency ?? (cost != null ? accountCurrency : undefined),
  };
}
